# Echara's Place — QR menu with WhatsApp ordering

Live menu: https://rersheed.github.io/echaras-place/
Admin (edit menu): https://rersheed.github.io/echaras-place/admin.html

- `index.html` — customer menu. Customers pick items, options and quantity, choose pickup or delivery, and tap **Continue to WhatsApp** to send the order.
- `admin.html` — log in to add/edit items, prices, options, photos, sold-out status and shop settings.
- `supabase-setup.sql` — run once in Supabase → SQL Editor (put your email on the marked line first).
- `img/qr-card.png` — printable QR code that opens the menu.

Data is stored in Supabase (tables: categories, items, settings, admins; storage bucket: menu-images).
