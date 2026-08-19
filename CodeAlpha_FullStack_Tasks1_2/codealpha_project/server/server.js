const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'codealpha-demo-secret-change-me';
const db = new Database(path.join(__dirname, '..', 'data', 'codealpha.db'));
db.pragma('foreign_keys = ON');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      bio TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      image TEXT NOT NULL,
      category TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Processing',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      image TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      PRIMARY KEY(user_id, post_id),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL,
      following_id INTEGER NOT NULL,
      PRIMARY KEY(follower_id, following_id),
      CHECK(follower_id <> following_id),
      FOREIGN KEY(follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(following_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  if (db.prepare('SELECT COUNT(*) AS c FROM products').get().c === 0) {
    const insert = db.prepare('INSERT INTO products(name,description,price,image,category,stock) VALUES (?,?,?,?,?,?)');
    const seed = [
      ['Aurora Laptop','14-inch performance laptop for study and development.',899,'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80','Laptops',12],
      ['Nova Headphones','Wireless noise-cancelling headphones with 30-hour battery.',129,'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80','Audio',25],
      ['Pixel Phone','Modern smartphone with a vivid OLED display and fast charging.',699,'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80','Phones',18],
      ['Orbit Keyboard','Mechanical keyboard with hot-swappable switches.',89,'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80','Accessories',30],
      ['Studio Monitor','Compact monitor for coding, design and productivity.',249,'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80','Monitors',9],
      ['Smart Watch','Fitness and productivity watch with AMOLED display.',159,'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80','Wearables',20]
    ];
    const tx = db.transaction(rows => rows.forEach(r => insert.run(...r)));
    tx(seed);
  }
}
initDb();

function auth(req,res,next){
  const token = (req.headers.authorization || '').replace('Bearer ','');
  if(!token) return res.status(401).json({error:'Authentication required'});
  try { req.user = jwt.verify(token, JWT_SECRET); next(); } catch { res.status(401).json({error:'Invalid or expired token'}); }
}
function publicUser(id){ return db.prepare('SELECT id,name,email,bio,created_at FROM users WHERE id=?').get(id); }

app.post('/api/auth/register', async (req,res)=>{
  const {name,email,password}=req.body;
  if(!name || !email || !password || password.length<6) return res.status(400).json({error:'Name, email and password (6+ chars) are required'});
  try {
    const hash = await bcrypt.hash(password,10);
    const result = db.prepare('INSERT INTO users(name,email,password) VALUES (?,?,?)').run(name.trim(),email.toLowerCase().trim(),hash);
    const user = publicUser(result.lastInsertRowid);
    const token = jwt.sign({id:user.id,name:user.name},JWT_SECRET,{expiresIn:'7d'});
    res.status(201).json({token,user});
  } catch(e){ res.status(400).json({error:e.code==='SQLITE_CONSTRAINT_UNIQUE'?'Email already registered':'Registration failed'}); }
});
app.post('/api/auth/login', async (req,res)=>{
  const {email,password}=req.body;
  const user = db.prepare('SELECT * FROM users WHERE email=?').get((email||'').toLowerCase().trim());
  if(!user || !(await bcrypt.compare(password||'',user.password))) return res.status(401).json({error:'Invalid email or password'});
  const safe = publicUser(user.id); const token=jwt.sign({id:user.id,name:user.name},JWT_SECRET,{expiresIn:'7d'});
  res.json({token,user:safe});
});
app.get('/api/me',auth,(req,res)=>res.json(publicUser(req.user.id)));

// TASK 1: E-commerce APIs
app.get('/api/products',(req,res)=>{
  const q=(req.query.q||'').trim();
  const category=(req.query.category||'').trim();
  let sql='SELECT * FROM products WHERE 1=1'; const params=[];
  if(q){sql+=' AND (name LIKE ? OR description LIKE ?)'; params.push(`%${q}%`,`%${q}%`)}
  if(category){sql+=' AND category=?';params.push(category)}
  sql+=' ORDER BY id DESC';
  res.json(db.prepare(sql).all(...params));
});
app.get('/api/products/:id',(req,res)=>{const p=db.prepare('SELECT * FROM products WHERE id=?').get(req.params.id); p?res.json(p):res.status(404).json({error:'Product not found'})});
app.post('/api/orders',auth,(req,res)=>{
  const items=Array.isArray(req.body.items)?req.body.items:[];
  if(!items.length) return res.status(400).json({error:'Cart is empty'});
  const get=db.prepare('SELECT * FROM products WHERE id=?'); let total=0; const normalized=[];
  for(const item of items){const p=get.get(item.productId);const qty=Number(item.quantity); if(!p||!Number.isInteger(qty)||qty<1||qty>p.stock) return res.status(400).json({error:`Invalid quantity/stock for ${p?.name||'product'}`}); total+=p.price*qty; normalized.push({p,qty});}
  const createOrder=db.transaction(()=>{
    const order=db.prepare('INSERT INTO orders(user_id,total) VALUES (?,?)').run(req.user.id,total);
    const add=db.prepare('INSERT INTO order_items(order_id,product_id,quantity,price) VALUES (?,?,?,?)');
    const reduce=db.prepare('UPDATE products SET stock=stock-? WHERE id=?');
    normalized.forEach(({p,qty})=>{add.run(order.lastInsertRowid,p.id,qty,p.price);reduce.run(qty,p.id)});
    return order.lastInsertRowid;
  });
  const id=createOrder(); res.status(201).json({message:'Order placed successfully',orderId:id,total});
});
app.get('/api/orders',auth,(req,res)=>res.json(db.prepare(`SELECT o.*, GROUP_CONCAT(p.name || ' x' || oi.quantity, ', ') items FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN products p ON p.id=oi.product_id WHERE o.user_id=? GROUP BY o.id ORDER BY o.id DESC`).all(req.user.id)));

// TASK 2: Social APIs
app.get('/api/users',auth,(req,res)=>res.json(db.prepare('SELECT id,name,bio FROM users WHERE id<>? ORDER BY name').all(req.user.id)));
app.get('/api/feed',auth,(req,res)=>{
  const rows=db.prepare(`SELECT p.*,u.name author,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) likeCount,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) commentCount,(SELECT COUNT(*) FROM likes l2 WHERE l2.post_id=p.id AND l2.user_id=?) liked FROM posts p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC`).all(req.user.id);
  res.json(rows);
});
app.post('/api/posts',auth,(req,res)=>{const content=(req.body.content||'').trim();if(!content)return res.status(400).json({error:'Post content is required'});const r=db.prepare('INSERT INTO posts(user_id,content,image) VALUES (?,?,?)').run(req.user.id,content,(req.body.image||'').trim());res.status(201).json({id:r.lastInsertRowid})});
app.delete('/api/posts/:id',auth,(req,res)=>{const r=db.prepare('DELETE FROM posts WHERE id=? AND user_id=?').run(req.params.id,req.user.id);r.changes?res.json({message:'Deleted'}):res.status(404).json({error:'Post not found'})});
app.post('/api/posts/:id/like',auth,(req,res)=>{const post=db.prepare('SELECT id FROM posts WHERE id=?').get(req.params.id);if(!post)return res.status(404).json({error:'Post not found'});const existing=db.prepare('SELECT 1 FROM likes WHERE user_id=? AND post_id=?').get(req.user.id,req.params.id);if(existing)db.prepare('DELETE FROM likes WHERE user_id=? AND post_id=?').run(req.user.id,req.params.id);else db.prepare('INSERT INTO likes(user_id,post_id) VALUES (?,?)').run(req.user.id,req.params.id);res.json({liked:!existing})});
app.get('/api/posts/:id/comments',auth,(req,res)=>res.json(db.prepare('SELECT c.*,u.name author FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.id ASC').all(req.params.id)));
app.post('/api/posts/:id/comments',auth,(req,res)=>{const content=(req.body.content||'').trim();if(!content)return res.status(400).json({error:'Comment required'});const r=db.prepare('INSERT INTO comments(post_id,user_id,content) VALUES (?,?,?)').run(req.params.id,req.user.id,content);res.status(201).json({id:r.lastInsertRowid})});
app.post('/api/users/:id/follow',auth,(req,res)=>{if(Number(req.params.id)===req.user.id)return res.status(400).json({error:'You cannot follow yourself'});const exists=db.prepare('SELECT 1 FROM follows WHERE follower_id=? AND following_id=?').get(req.user.id,req.params.id);if(exists)db.prepare('DELETE FROM follows WHERE follower_id=? AND following_id=?').run(req.user.id,req.params.id);else db.prepare('INSERT INTO follows(follower_id,following_id) VALUES (?,?)').run(req.user.id,req.params.id);res.json({following:!exists})});
app.get('/api/profile/:id',auth,(req,res)=>{const u=publicUser(req.params.id);if(!u)return res.status(404).json({error:'User not found'});const followers=db.prepare('SELECT COUNT(*) c FROM follows WHERE following_id=?').get(u.id).c;const following=db.prepare('SELECT COUNT(*) c FROM follows WHERE follower_id=?').get(u.id).c;const isFollowing=!!db.prepare('SELECT 1 FROM follows WHERE follower_id=? AND following_id=?').get(req.user.id,u.id);res.json({...u,followers,following,isFollowing})});

app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'..','public','index.html')));
app.listen(PORT,()=>console.log(`CodeAlpha project running at http://localhost:${PORT}`));
