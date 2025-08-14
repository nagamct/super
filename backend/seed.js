import { db, ensureSchema } from './src/db.js';

ensureSchema();

db.exec('DELETE FROM customers; DELETE FROM items; VACUUM;');

const customers = [
  { name: 'Ravi Kumar', phone: '9876543210', address: 'Anna Nagar, Chennai', state_code: '33' }, // TN
  { name: 'Priya Sharma', phone: '9876501234', address: 'HSR Layout, Bengaluru', state_code: '29' }, // KA
  { name: 'Sanjay Patel', phone: '9876512345', address: 'Bodakdev, Ahmedabad', state_code: '24' }, // GJ
  { name: 'Selvaraj Stores', phone: '044-22223333', address: 'T Nagar, Chennai', state_code: '33' }
];

const items = [
  { name: 'Parle-G Biscuit 200g', hsn_code: '1905', barcode: '8901719100010', price: 25, gst_percent: 18 },
  { name: 'Aashirvaad Atta 5kg',  hsn_code: '1101', barcode: '8901725182212', price: 275, gst_percent: 5 },
  { name: 'Tata Salt 1kg',       hsn_code: '2501', barcode: '8901234567009', price: 22, gst_percent: 0 },
  { name: 'Surf Excel 1kg',      hsn_code: '3402', barcode: '8901030712345', price: 199, gst_percent: 18 },
  { name: 'Fortune Sunflower Oil 1L', hsn_code: '1512', barcode: '8906007280001', price: 155, gst_percent: 5 },
  { name: 'Maggi Noodles 12-pack', hsn_code: '1902', barcode: '8901058851234', price: 120, gst_percent: 12 }
];

const insertCust = db.prepare(`INSERT INTO customers (name, phone, address, state_code) VALUES (?, ?, ?, ?)`);
for (const c of customers) insertCust.run(c.name, c.phone, c.address, c.state_code);

const insertItem = db.prepare(`INSERT INTO items (name, hsn_code, barcode, price, gst_percent) VALUES (?, ?, ?, ?, ?)`);
for (const i of items) insertItem.run(i.name, i.hsn_code, i.barcode, i.price, i.gst_percent);

console.log('Seed complete.');
