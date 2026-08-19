# CodeAlpha Full Stack Internship — Tasks 1 & 2

This repository implements two of the required CodeAlpha Full Stack Development tasks in one polished full-stack application:

- **Task 1 — Simple E-commerce Store:** product listing/search, product details in cards, persistent cart, authenticated order processing, stock validation, order history, and SQLite storage.
- **Task 2 — Social Media Platform:** registration/login, profiles, posts, comments, likes, follow/unfollow, feed, and SQLite storage.

## Stack
HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, SQLite (better-sqlite3), JWT and bcrypt.

## Run locally
1. Install Node.js 18+ (Node.js 24 is supported).
2. Open this folder in VS Code/terminal.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000`.

The SQLite database is created automatically in `data/codealpha.db` and demo products are seeded on first launch.

## Demo flow
Create an account, add products to the cart, place an order, open Orders, then use Social to publish a post, like/comment, and follow another registered user.

## API overview
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/products`
- `GET /api/products/:id`
- `POST /api/orders`
- `GET /api/orders`
- `GET /api/feed`
- `POST /api/posts`
- `DELETE /api/posts/:id`
- `POST /api/posts/:id/like`
- `GET/POST /api/posts/:id/comments`
- `GET /api/users`
- `POST /api/users/:id/follow`
- `GET /api/profile/:id`

## GitHub repository name
`CodeAlpha_FullStack_Tasks1_2`

## Internship note
The supplied CodeAlpha brief states that interns should complete **any 2 or 3 of the 4 tasks**, and that submitting only one task is considered incomplete. This package therefore includes Tasks 1 and 2. See the supplied brief for the official submission instructions.
