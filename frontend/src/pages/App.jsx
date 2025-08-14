import { useEffect, useMemo, useState } from 'react'
import { login, searchCustomers, searchItems, createInvoice } from '../api'

function debounce(fn, delay=300) {
  let t
  return (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), delay)
  }
}

function formatINR(n) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n || 0)
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '')
  if (!token) return <Login onAuthed={(t)=>{ localStorage.setItem('token', t); setToken(t) }} />

  return <InvoiceScreen />
}

function Login({ onAuthed }) {
  const [u, setU] = useState('admin')
  const [p, setP] = useState('admin123')
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault()
    setErr('')
    try {
      const { token } = await login(u,p)
      onAuthed(token)
    } catch (e) {
      setErr(e.response?.data?.error || e.message)
    }
  }
  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-bold">Login</h1>
        {err && <div className="text-red-600 text-sm">{err}</div>}
        <div>
          <label className="label">Username</label>
          <input className="input" value={u} onChange={e=>setU(e.target.value)} />
        </div>
        <div>
          <label className="label">Password</label>
          <input type="password" className="input" value={p} onChange={e=>setP(e.target.value)} />
        </div>
        <button className="btn btn-primary w-full">Sign in</button>
      </form>
    </div>
  )
}

function InvoiceScreen() {
  const [custQuery, setCustQuery] = useState('')
  const [custOptions, setCustOptions] = useState([])
  const [customer, setCustomer] = useState(null)

  const [rows, setRows] = useState([ newRow() ])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [invoiceDiscount, setInvoiceDiscount] = useState(0)

  const [barcode, setBarcode] = useState('') // input field for scanner

  const fetchCustomers = useMemo(() => debounce(async (q) => {
    const data = await searchCustomers(q)
    setCustOptions(data)
  }, 300), [])

  useEffect(() => { fetchCustomers(custQuery) }, [custQuery])

  async function addItemByBarcode(code) {
    const data = await searchItems(code)
    const found = data.find(d => String(d.barcode) === String(code))
    if (found) {
      setRows(prev => [...prev, newRow(found)])
      setBarcode('')
    } else {
      alert('No item found for barcode: ' + code)
    }
  }

  const totals = rows.reduce((acc, r) => {
    const price = Number(r.price || 0)
    const qty = Number(r.qty || 0)
    const gross = price * qty
    const disc = gross * (Number(r.discountPercent || 0) / 100)
    const amount = gross - disc
    // tax calc display-only; backend will split CGST/SGST or IGST
    const tax = amount * (Number(r.gst || 0) / 100)
    acc.subtotal += gross
    acc.discount += disc
    acc.tax += tax
    acc.total += amount + tax
    return acc
  }, { subtotal: 0, discount: 0, tax: 0, total: 0 })

  async function onSave(printPreview=false) {
    if (!customer) return alert('Please select a customer')
    if (!rows.length || rows.some(r => !r.item)) return alert('Add at least one item')
    setSaving(true); setMessage(null)
    try {
      const payload = {
        customerId: customer.id,
        items: rows.map(r => ({
          itemId: r.item.id,
          qty: Number(r.qty),
          price: Number(r.price),
          discountPercent: Number(r.discountPercent || 0)
        })),
        invoiceDiscount: Number(invoiceDiscount || 0)
      }
      const res = await createInvoice(payload)
      setMessage(`Saved invoice ${res.number}`)
      if (printPreview) {
        // open HTML preview using same data on client side
        const preview = window.open('', '_blank')
        preview.document.write(renderPrintHtml({
          number: res.number,
          date: new Date().toISOString().slice(0,10),
          customer,
          rows,
          totalsClient: totals,
          invoiceDiscount: Number(invoiceDiscount || 0)
        }))
        preview.document.close()
        setTimeout(()=>preview.print(), 500)
      } else {
        // PDF from server
        const url = `http://localhost:4000${res.pdfUrl}`
        window.open(url, '_blank')
      }
    } catch (e) {
      alert('Error saving: ' + (e.response?.data?.error || e.message))
    } finally {
      setSaving(false)
    }
  }

  function addRow() { setRows(prev => [...prev, newRow()]) }
  function removeRow(id) { setRows(prev => prev.filter(r => r.id !== id)) }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between no-print">
          <h1 className="text-3xl font-bold">Supermart Invoice</h1>
          <div className="flex gap-3">
            <button className="btn" onClick={()=>onSave(true)} disabled={saving}>
              {saving ? 'Saving…' : 'Save & Print Preview'}
            </button>
            <button className="btn btn-primary" onClick={()=>onSave(false)} disabled={saving}>
              {saving ? 'Saving…' : 'Save & Download PDF'}
            </button>
          </div>
        </header>

        {message && <div className="card no-print">{message}</div>}

        <section className="card no-print">
          <h2 className="text-xl font-semibold mb-4">Customer</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="label">Search customer</label>
              <input className="input" placeholder="Type name or phone…" value={custQuery} onChange={e => setCustQuery(e.target.value)} />
              {custOptions.length > 0 && (
                <div className="border rounded-xl mt-1 max-h-48 overflow-auto">
                  {custOptions.map(c => (
                    <div key={c.id}
                         className={`px-3 py-2 cursor-pointer hover:bg-indigo-50 ${customer?.id===c.id ? 'bg-indigo-100' : ''}`}
                         onClick={() => setCustomer(c)}>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-gray-500">{c.phone} • {c.address} • State {c.state_code || '—'}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="label">Selected customer</label>
              <input className="input" value={customer ? `${customer.name} (${customer.phone || '—'})` : ''} readOnly placeholder="None selected" />
            </div>
          </div>
        </section>

        <section className="card no-print">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">Items</h2>
            <button className="btn" onClick={addRow}>+ Add Item</button>
          </div>

          <div className="grid md:grid-cols-4 gap-3 mb-3">
            <div className="md:col-span-2">
              <label className="label">Barcode (scan or type)</label>
              <input className="input" value={barcode} onChange={e=>setBarcode(e.target.value)} onKeyDown={(e)=>{ if(e.key==='Enter'){ addItemByBarcode(barcode) }}} placeholder="Focus here and scan…" />
            </div>
            <div className="md:col-span-2">
              <label className="label">Invoice Discount (₹)</label>
              <input className="input text-right" type="number" value={invoiceDiscount} onChange={e=>setInvoiceDiscount(e.target.value)} />
            </div>
          </div>

          <div className="hidden md:grid grid-cols-12 font-semibold text-sm text-gray-500 pb-2 border-b">
            <div className="col-span-4">Item</div>
            <div className="col-span-2">HSN Code</div>
            <div className="col-span-2 text-right">Rate (₹)</div>
            <div className="col-span-1 text-right">Qty</div>
            <div className="col-span-1 text-right">Disc %</div>
            <div className="col-span-2 text-right">Amount (₹)</div>
          </div>

          <div className="space-y-3 mt-3">
            {rows.map((r) => (
              <ItemRow key={r.id}
                row={r}
                onChange={(nr)=>setRows(prev=>prev.map(p=>p.id===r.id?nr:p))}
                onRemove={()=>removeRow(r.id)} />
            ))}
          </div>

          <div className="mt-6 border-t pt-4">
            <div className="flex justify-end text-right space-y-1">
              <div className="w-full md:w-1/2 lg:w-1/3 space-y-1">
                <div className="flex justify-between">
                  <div className="font-medium">Subtotal</div>
                  <div>{formatINR(totals.subtotal)}</div>
                </div>
                <div className="flex justify-between">
                  <div className="font-medium">Discount</div>
                  <div>{formatINR(totals.discount + Number(invoiceDiscount || 0))}</div>
                </div>
                <div className="flex justify-between">
                  <div className="font-medium">Estimated Tax</div>
                  <div>{formatINR(totals.tax)}</div>
                </div>
                <div className="flex justify-between text-lg">
                  <div className="font-semibold">Total</div>
                  <div className="font-semibold">{formatINR(Math.max(0, totals.total - Number(invoiceDiscount || 0)))}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="text-center text-xs text-gray-500 no-print">Demo build • Extend with stock, returns, etc.</footer>
      </div>
    </div>
  )
}

function newRow(prefItem=null) {
  const base = { id: Date.now()+Math.random(), item: null, qty: 1, price: 0, gst: 0, discountPercent: 0 }
  if (prefItem) return { ...base, item: prefItem, price: prefItem.price, gst: prefItem.gst_percent }
  return base
}

function ItemRow({ row, onChange, onRemove }) {
  const [options, setOptions] = useState([])
  const [q, setQ] = useState('')
  const fetchItems = useMemo(() => debounce(async (q) => {
    const data = await searchItems(q)
    setOptions(data)
  }, 300), [])

  useEffect(() => { fetchItems(q) }, [q])

  function pick(item) {
    onChange({ ...row, item, price: item.price, gst: item.gst_percent })
    setQ(item.name)
  }

  const gross = Number(row.price||0) * Number(row.qty||0)
  const disc = gross * (Number(row.discountPercent||0)/100)
  const amount = gross - disc

  return (
    <div className="row">
      <div className="col-span-12 md:col-span-4">
        <input className="input" placeholder="Search item (name, HSN, barcode)…" value={q} onChange={e=>setQ(e.target.value)} />
        {options.length > 0 && (
          <div className="border rounded-xl mt-1 max-h-40 overflow-auto">
            {options.map(o => (
              <div key={o.id}
                   className={`px-3 py-2 cursor-pointer hover:bg-indigo-50 ${row.item?.id===o.id ? 'bg-indigo-100' : ''}`}
                   onClick={()=>pick(o)}>
                <div className="font-medium">{o.name}</div>
                <div className="text-xs text-gray-500">HSN {o.hsn_code || '—'} • ₹{o.price} • GST {o.gst_percent}% • {o.barcode || ''}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="col-span-6 md:col-span-2">
        <input className="input" value={row.item?.hsn_code || ''} readOnly placeholder="HSN"/>
      </div>
      <div className="col-span-6 md:col-span-2">
        <input className="input text-right" type="number" value={row.price} onChange={e=>onChange({ ...row, price: Number(e.target.value) })}/>
      </div>
      <div className="col-span-4 md:col-span-1">
        <input className="input text-right" type="number" min="1" value={row.qty} onChange={e=>onChange({ ...row, qty: Number(e.target.value) })}/>
      </div>
      <div className="col-span-4 md:col-span-1">
        <input className="input text-right" type="number" min="0" value={row.discountPercent} onChange={e=>onChange({ ...row, discountPercent: Number(e.target.value) })}/>
      </div>
      <div className="col-span-2 md:col-span-1">
        <input className="input text-right" readOnly value={amount.toFixed(2)} />
      </div>
      <div className="col-span-2 md:col-span-1 flex justify-end">
        <button className="btn" onClick={onRemove}>✕</button>
      </div>
    </div>
  )
}

function renderPrintHtml({ number, date, customer, rows, totalsClient, invoiceDiscount }) {
  const rupee = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n||0)
  const total = Math.max(0, totalsClient.total - Number(invoiceDiscount||0))
  const lines = rows.map(r => {
    const gross = Number(r.price||0) * Number(r.qty||0)
    const disc = gross * (Number(r.discountPercent||0)/100)
    const amount = gross - disc
    return `<tr>
      <td>${r.item?.name||''}</td>
      <td>${r.item?.hsn_code||''}</td>
      <td style="text-align:right">${rupee(r.price)}</td>
      <td style="text-align:right">${r.qty}</td>
      <td style="text-align:right">${rupee(amount)}</td>
    </tr>`
  }).join('')
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>${number}</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial; }
  .wrap { width: 800px; margin: 0 auto; }
  h1 { margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 1px solid #ddd; padding: 8px; font-size: 14px; }
  th { text-align: left; background: #f5f5f5; }
  .right { text-align: right; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>Supermart Invoice (Preview)</h1>
    <div>Invoice: <b>${number}</b> &nbsp; Date: ${date}</div>
    <div>Customer: <b>${customer?.name||''}</b> • ${customer?.phone||''} • ${customer?.address||''}</div>
    <br/>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th>HSN Code</th>
          <th class="right">Rate (₹)</th>
          <th class="right">Quantity</th>
          <th class="right">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${lines}
      </tbody>
    </table>
    <br/>
    <table>
      <tbody>
        <tr><td class="right"><b>Subtotal</b></td><td class="right">${rupee(totalsClient.subtotal)}</td></tr>
        <tr><td class="right"><b>Discount</b></td><td class="right">${rupee(totalsClient.discount + Number(invoiceDiscount||0))}</td></tr>
        <tr><td class="right"><b>Estimated Tax</b></td><td class="right">${rupee(totalsClient.tax)}</td></tr>
        <tr><td class="right"><b>Grand Total</b></td><td class="right"><b>${rupee(total)}</b></td></tr>
      </tbody>
    </table>
  </div>
</body>
</html>`
}
