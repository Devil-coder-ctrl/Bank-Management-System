import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  query,
  where,
  onSnapshot,
  writeBatch,
  runTransaction,
  increment,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

// 1) Paste your own config from the Firebase console
const firebaseConfig = {
  apiKey: "AIzaSyAoqBb5CQrfPGxXs327ssqqJqzEtDcUjlQ",
  authDomain: "bank-system-4422.firebaseapp.com",
  projectId: "bank-system-4422",
  appId: "1:986327996370:web:4539f2e97b4403711a1a0b",
};
// 2) Your Google email (the same one as in firestore.rules)
const ADMIN_EMAIL = "rahidahmedrokon60@gmail.com";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app),
  db = getFirestore(app);
const $ = (id) => document.getElementById(id);
const OVERDRAFT = 5000;
let user,
  isAdmin,
  accounts = [],
  stops = [];

// Clock and calendar
function tick() {
  $("clock").textContent = new Date().toLocaleString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
tick();
setInterval(tick, 1000);

function check(ok, text) {
  if (!ok) throw new Error(text);
}
function on(id, fn) {
  $(id).onclick = async () => {
    $(id).disabled = true;
    try {
      $("msg").textContent = (await fn()) || "";
    } catch (e) {
      $("msg").textContent = e.message;
    }
    $(id).disabled = false;
  };
}

// Login
on("login", async () => {
  await signInWithEmailAndPassword(auth, $("email").value, $("pass").value);
});
on("signup", async () => {
  await createUserWithEmailAndPassword(auth, $("email").value, $("pass").value);
});
on("google", async () => {
  await signInWithPopup(auth, new GoogleAuthProvider());
});
on("logout", async () => {
  await signOut(auth);
});

onAuthStateChanged(auth, (u) => {
  stops.forEach((stop) => stop());
  stops = [];
  user = u;
  accounts = [];
  isAdmin = !!u && u.emailVerified && u.email === ADMIN_EMAIL;
  $("rows").replaceChildren();
  $("history").replaceChildren();
  $("from").replaceChildren();
  $("auth").hidden = !!u;
  $("user").hidden = !u || isAdmin;
  $("list").hidden = $("historyBox").hidden = $("logout").hidden = !u;
  $("adminTools").hidden = !isAdmin;
  if (!u) return;
  $("listTitle").textContent = isAdmin
    ? "Admin panel: all accounts"
    : "My accounts";
  $("historyTitle").textContent = isAdmin
    ? "All transaction history"
    : "My transaction history";

  const accQ = isAdmin
    ? collection(db, "accounts")
    : query(collection(db, "accounts"), where("owner", "==", u.uid));
  const txQ = isAdmin
    ? collection(db, "transactions")
    : query(
        collection(db, "transactions"),
        where("uids", "array-contains", u.uid),
      );
  const fail = (e) => ($("msg").textContent = e.message);

  stops.push(
    onSnapshot(
      accQ,
      (snap) => {
        accounts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const chosen = $("from").value;
        $("from").replaceChildren(
          ...accounts.map((a) => new Option(`${a.id} (${a.type})`, a.id)),
        );
        if (accounts.some((a) => a.id === chosen)) $("from").value = chosen;
        render();
      },
      fail,
    ),
  );

  stops.push(
    onSnapshot(
      txQ,
      (snap) => {
        $("history").replaceChildren();
        snap.docs
          .map((d) => d.data())
          .sort((a, b) => b.at - a.at)
          .forEach((t) =>
            addRow("history", [
              new Date(t.at).toLocaleString(),
              t.type,
              t.from,
              t.to,
              t.amount.toFixed(2),
            ]),
          );
      },
      fail,
    ),
  );
});

function addRow(id, cells) {
  const tr = $(id).insertRow();
  cells.forEach((c) => (tr.insertCell().textContent = c));
}
const found = () => {
  const q = isAdmin ? $("search").value.toLowerCase() : "";
  return accounts.filter(
    (a) => a.id.includes(q) || a.name.toLowerCase().includes(q),
  );
};
function render() {
  $("rows").replaceChildren();
  found().forEach((a) =>
    addRow("rows", [a.id, a.type, a.name, a.phone, a.balance.toFixed(2)]),
  );
}
$("search").oninput = render;

const record = (type, from, to, amount, uids) => ({
  type,
  from,
  to,
  amount,
  uids,
  at: Date.now(),
});

on("open", async () => {
  const name = $("name").value.trim(),
    phone = $("phone").value.trim();
  check(name && phone, "Enter name and phone.");
  const id = String(Math.floor(10000000 + Math.random() * 90000000));
  const batch = writeBatch(db);
  batch.set(doc(db, "accounts", id), {
    owner: user.uid,
    name,
    phone,
    type: $("type").value,
    balance: 0,
  });
  batch.set(doc(db, "directory", id), { uid: user.uid });
  await batch.commit();
  return "Account created: " + id;
});

async function move(kind) {
  const id = $("from").value,
    amount = Math.round(+$("amount").value * 100) / 100;
  check(id, "Open an account first.");
  check(amount > 0 && Number.isFinite(amount), "Enter a valid amount.");
  let to = "-",
    uids = [user.uid];
  if (kind === "Transfer") {
    to = $("to").value.trim();
    check(/^\d{8}$/.test(to) && to !== id, "Enter a valid receiver account.");
    const receiver = await getDoc(doc(db, "directory", to));
    check(receiver.exists(), "Receiver account not found.");
    uids = [...new Set([user.uid, receiver.data().uid])];
  }
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "accounts", id),
      a = (await tx.get(ref)).data();
    const balance = a.balance + (kind === "Deposit" ? amount : -amount);
    check(
      balance >= (a.type === "Current" ? -OVERDRAFT : 0),
      "Insufficient balance.",
    );
    tx.update(ref, { balance });
    if (kind === "Transfer")
      tx.update(doc(db, "accounts", to), { balance: increment(amount) });
    tx.set(
      doc(collection(db, "transactions")),
      record(
        kind,
        kind === "Deposit" ? "-" : id,
        kind === "Deposit" ? id : to,
        amount,
        uids,
      ),
    );
  });
  return kind + " successful.";
}
on("deposit", () => move("Deposit"));
on("withdraw", () => move("Withdraw"));
on("transfer", () => move("Transfer"));

// Admin only
on("interest", async () => {
  const list = found();
  check(
    list.length === 1 && list[0].type === "Savings",
    "Search until one savings account is shown.",
  );
  const a = list[0],
    amount = Math.round(a.balance * 5) / 100;
  check(amount > 0, "No interest to add.");
  const batch = writeBatch(db);
  batch.update(doc(db, "accounts", a.id), { balance: increment(amount) });
  batch.set(
    doc(collection(db, "transactions")),
    record("Interest", "-", a.id, amount, [a.owner]),
  );
  await batch.commit();
  return "Interest added.";
});
on("csv", () => {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const rows = [
    ["Account", "Type", "Name", "Phone", "Balance"],
    ...accounts.map((a) => [a.id, a.type, a.name, a.phone, a.balance]),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([rows.map((r) => r.map(q).join(",")).join("\n")], {
      type: "text/csv",
    }),
  );
  link.download = "accounts.csv";
  link.click();
});
