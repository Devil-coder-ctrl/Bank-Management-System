# Bank Management System

A web-based bank management system built with HTML, CSS, JavaScript and Firebase.

## Features

- Sign up and log in with email/password or Google
- Open Savings and Current accounts
- Deposit, withdraw and transfer money
- Users see only their own accounts and transaction history
- Admin panel: all accounts, all history, search, 5% interest and CSV download
- Live date and time, dark mode and animated design

## Tech Stack

HTML, CSS, JavaScript, Firebase Authentication, Cloud Firestore

## Setup

1. Create a Firebase project.
2. Enable Email/Password and Google sign-in.
3. Create a Firestore database.
4. Add your Firebase config to `script.js`.
5. Set your admin email in `script.js` and `firestore.rules`.
6. Publish `firestore.rules`.

## Run

```
npx serve -l 5500
```

Live demo:(https://bank-system-4422.web.app)

## Note

This is an educational project. Balance calculations run in the browser, so it is not safe for real banking.
