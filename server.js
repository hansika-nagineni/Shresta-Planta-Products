const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Simple in-memory products list
const products = [
  { id: 'p1', name: 'Nitrogen Fertilizer 25kg', price: 1200, desc: 'High-quality N fertilizer.' },
  { id: 'p2', name: 'Phosphate Fertilizer 25kg', price: 1400, desc: 'Balanced P fertilizer.' },
  { id: 'p3', name: 'Potash Fertilizer 25kg', price: 1500, desc: 'High K content.' },
  { id: 'p4', name: 'Organic Compost 20kg', price: 800, desc: 'Natural organic compost.' }
];

const orders = {}; // simple in-memory orders store (for demo)

// view engine and static
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());
app.use(session({
  secret: 'replace-with-a-secret-key',
  resave: false,
  saveUninitialized: true
}));

// helper: ensure cart
function getCart(req) {
  if (!req.session.cart) req.session.cart = [];
  return req.session.cart;
}

app.get('/', (req, res) => {
  res.render('index', { products });
});

app.post('/add-to-cart', (req, res) => {
  const { id, qty } = req.body;
  const product = products.find(p => p.id === id);
  if (!product) return res.status(404).send('Product not found');
  const cart = getCart(req);
  const existing = cart.find(c => c.id === id);
  if (existing) existing.qty += Number(qty || 1);
  else cart.push({ id: product.id, name: product.name, price: product.price, qty: Number(qty || 1) });
  res.redirect('/cart');
});

app.get('/cart', (req, res) => {
  const cart = getCart(req);
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  res.render('cart', { cart, total });
});

app.post('/update-cart', (req, res) => {
  const { id, qty } = req.body;
  const cart = getCart(req);
  const item = cart.find(i => i.id === id);
  if (item) {
    item.qty = Number(qty) || 0;
    if (item.qty <= 0) req.session.cart = cart.filter(i => i.id !== id);
  }
  res.redirect('/cart');
});

// Checkout: create an order and generate QR
app.post('/checkout', async (req, res) => {
  const cart = getCart(req);
  if (!cart || cart.length === 0) return res.redirect('/cart');

  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const orderId = 'ORD-' + uuidv4().slice(0, 8);
  const order = {
    id: orderId,
    items: cart,
    total,
    status: 'pending',
    createdAt: new Date()
  };
  orders[orderId] = order;

  // === UPI style payload (for demo) ===
  // NOTE: replace merchant@upi with your real UPI ID when ready.
  // Many UPI apps accept the "upi://pay?pa=...&pn=...&am=...&tn=..."
  const upiId = '8019625024-2@ybl'; // <-- CHANGE to your merchant UPI ID for real payments
  const payeeName = 'FertiShop';
  const amount = order.total.toFixed(2);
  const upiPayload = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${encodeURIComponent(amount)}&tn=${encodeURIComponent(orderId)}`;

  try {
    const qrDataUrl = await QRCode.toDataURL(upiPayload);
    // Keep order with qr for demo view
    order.qr = qrDataUrl;
    req.session.cart = []; // clear cart after creating order (optional)
    res.render('checkout', { order });
  } catch (err) {
    console.error('QR generation error', err);
    res.status(500).send('Failed to create QR code.');
  }
});

// For demo/testing: confirm payment (in real app, you'd use a payment gateway/webhook)
app.post('/confirm-payment', (req, res) => {
  const { orderId } = req.body;
  if (!orderId || !orders[orderId]) return res.status(404).send('Order not found');
  orders[orderId].status = 'paid';
  res.render('order', { order: orders[orderId] });
});

app.get('/order/:id', (req, res) => {
  const o = orders[req.params.id];
  if (!o) return res.status(404).send('Order not found');
  res.render('order', { order: o });
});

app.listen(PORT, () => {
  console.log(`Ferti-shop running on http://localhost:${PORT}`);
});
