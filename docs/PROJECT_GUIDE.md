# Halfस्केच — Project Guide

The single place to understand this website and to run the monthly **Mail Club**. It is written for two readers:

- **You (the studio)** — follow the checklists and copy the prompt templates.
- **An AI assistant (Claude, etc.)** — read this whole file before changing anything; the rules in [§8](#8-rules-for-ai-assistants) are binding.

---

## 1. What the website is

**Halfस्केच** ("halfsketch", Instagram [@halfsketch.in](https://www.instagram.com/halfsketch.in/)) is a small Indian online shop for **hand-painted watercolour & ink pieces** made by two people, **Nikhil & Disha**. Tagline: *"A little unfinished. A lot of you."*

| What is sold | Usual price | Notes |
|---|---|---|
| Bookmarks | ₹80 | Mostly one-of-a-kind, cotton tassel |
| Postcards | ₹180 | |
| Calendars | not priced yet | Show "Coming soon" until priced |
| **Mail Club** | **₹299** per parcel | A themed monthly parcel of art + a letter. One-time purchase, **not** a subscription |

- Shipping: **₹90 per order**, India only (`SHIPPING_RUPEES` in `src/lib/offers.ts`).
- Payment: **UPI QR code** after checkout. The studio checks the payment by hand and marks the order paid in Admin. No payment gateway yet.
- Admin: only the two studio Google accounts (listed in `src/lib/admins.ts` and `firestore.rules`) can use `/admin`.

### Pages

| URL | What it is |
|---|---|
| `/` | Home: hero, Mail Club teaser, collections, about |
| `/shop` | All pieces except the Mail Club, filterable by category |
| `/shop/<slug>` | One piece. Mail Club slugs redirect to `/mail-club` |
| `/mail-club` | This month's Mail Club. `?edition=<slug>` shows an older edition |
| `/story` | About Nikhil & Disha |
| `/cart` → `/checkout` → `/payment` → `/order-confirmation` | Buying flow |
| `/account`, `/sign-in` | Customer orders and profile (Firebase Auth) |
| `/contact` | Support form (saved as a ticket) |
| `/admin` | Studio tabs: Overview, Orders, Stock, Products, Reviews, Offers, Tickets |

---

## 2. How it is built

| Layer | Technology |
|---|---|
| Framework | **TanStack Start** (React 19, server-side rendering), built with **Vite 8** and **Nitro** |
| Styling | Tailwind CSS v4 and shadcn/Radix components (`src/components/ui/`) |
| Data / Auth | **Firebase**: Firestore and Auth. The Supabase/Drizzle files in the repo are unused template leftovers |
| Hosting | **Vercel** (`vercel.json`). The repo is also connected to **Lovable**: pushes to `master` sync to the Lovable editor |
| Tests | Vitest (`npm test`) |

### Key files

| File | Role |
|---|---|
| `src/lib/products.ts` | **Product catalogue and Mail Club editions.** The single source of truth for pieces |
| `src/lib/studio.ts` | Firestore reads/writes: listings (stock/price overrides), reviews, tickets, customers, and the admin photo compressor |
| `src/lib/orders.functions.ts` | `createOrder` server function. **Prices are only decided here**, never in the browser |
| `src/lib/orders-db.ts` | Saving and updating orders in Firestore |
| `src/lib/offers.ts` | Promo codes and shipping |
| `src/routes/*.tsx` | One file per page (file-based routing; `__root.tsx` wraps every page) |
| `firestore.rules` | Who can read/write what |
| `scripts/optimize-images.mjs` | Image compressor (`npm run optimize:images`) |
| `vercel.json` | Long-term cache headers for images |

### How product data works

1. **Code** (`PRODUCTS` in `products.ts`) holds each piece's name, story, images and default price.
2. **Firestore `listings/{slug}`** holds what changes from day to day: `stock`, `soldOut`, and price or name overrides. These are set in **Admin → Stock** and **Admin → Products**.
3. The app combines the two with `overlay()`. A piece is **sold out at stock 0 or while paused**.
4. **Photos list themselves.** Any file in `public/assets/` named `<name>_bookmark.webp`, `<name>_postcard.webp` or `<name>_calendar.webp` automatically becomes a shop product (see `productFromFile`).
   - The **only exception** is files starting with `mc_`, which are kept for the Mail Club.
5. Orders: the browser sends the cart, `createOrder` prices it on the server, and the browser saves it to Firestore `orders`. Marking an order **paid** subtracts its quantities from stock.

---

## 3. Images: where they live and how they're optimized

### Where

| Folder | What goes there | Published? |
|---|---|---|
| `public/assets/` | **All site photos**, served at `/assets/<filename>`. Pages must point at the `.webp` versions | Yes, everything in this folder is public |
| `public/illustrations/` | Homepage hero SVG | Yes |
| `public/` | `favicon.png`, `halfsketch-logo.png` (placeholder for pieces with no photo) | Yes |
| `src/assets/` | Old originals. Nothing imports them | Not deployed, but they take space in git |
| Firestore `listings/{slug}.image` | Photos uploaded in Admin → Products, compressed in the browser to a ≤900px JPEG data URL | Yes. Use sparingly: these are downloaded on every page |

### How they're optimized

1. **Compression:** `npm run optimize:images` runs `scripts/optimize-images.mjs`. For every `.png`/`.jpg`/`.jpeg` in `public/assets/`, it writes a `.webp` next to it:
   - EXIF orientation is fixed
   - longest side capped at **1400px**
   - WebP quality **78**
   - Typical result: **2–3 MB becomes 90–240 KB**
   - Running it again just regenerates the same `.webp` files, so it's safe to repeat.
2. **Caching:** `vercel.json` serves `/assets/*` and every image with `Cache-Control: max-age=31536000, immutable`, meaning **browsers keep each file for a year**.
   - ⚠️ **Never replace an image under the same filename.** Visitors will keep seeing the old one. Use a new name (`_v2`, `_v3`…) and update the path in the code.
3. **In the page:**
   - Images that matter first get `fetchPriority="high"`: the hero, the main product photo, the Mail Club cover and the logo.
   - Everything else gets `loading="lazy" decoding="async"`.
   - Images set `width` and `height` so the layout doesn't jump while they load.
4. **Originals:** Only the `.webp` files are committed. Keep the original PNG/JPG/PDF files out of git: they're about 3 MB each and become public if committed under `public/`.

### Naming rules (very important)

| You want | Name it | Result |
|---|---|---|
| A new shop piece | `<words>_bookmark.png` / `_postcard.png` / `_calendar.png` | Becomes a shop product automatically (e.g. `red_house_bookmark` → "Red House", `/shop/red-house-bookmark`) |
| A Mail Club inclusion photo | `mc_<mon>_<piece>.png` (e.g. `mc_dec_penguin.png`) | The `mc_` prefix keeps it **out** of the shop |
| A Mail Club cover | `mail_club_<month>_cover.png` (add `_v2`, `_v3` for replacements) | Used only where the code points to it |

❌ `dec_snowman_bookmark.png` (no `mc_` prefix) would appear in the shop as an ₹80 bookmark by mistake.

---

## 4. The Mail Club

### What it is
A themed parcel for one month: small art pieces plus a **personal letter** ("Dear you, …"), sold once, ₹299, in limited copies. Each edition has a **theme**, a one-line **message**, a **summary**, a list of **included pieces** with photos, a **cover collage** and the **letter text**.

### How it works in code
- Editions live in `MAIL_CLUB_EDITIONS` in `src/lib/products.ts`, **newest first**.
  - The **first** edition is "this month". It is what `/mail-club` and the homepage show (`export const MAIL_CLUB = MAIL_CLUB_EDITIONS[0]`).
  - Older editions stay **orderable** through the switcher at the top of `/mail-club` (`/mail-club?edition=november-mail-club`) for as long as they have copies.
- Each edition automatically becomes a product named `"<Month> Mail Club"`, priced at ₹299. It starts **closed** ("Opening soon").
- **An edition opens only when it has copies.** Set them in **Admin → Stock**; changes show up immediately without a deploy.
  - Set the copies to 0 (or pause the edition) to stop selling it.
- Each order line stores the edition id (e.g. `mail-club-2026-12`), so orders for different months stay separate.

### Edition fields (`MailClubEdition`)

| Field | Example (December 2026) |
|---|---|
| `id` | `mc-2026-12` |
| `slug` | `december-mail-club` |
| `edition` | `mail-club-2026-12` |
| `month` / `editionLabel` | `December` / `December edition` |
| `price` | `299` |
| `createdAt` | `2026-12-01` |
| `theme` | `All Roads Lead Home` |
| `message` | `Some journeys are about finding your way out. Some are about finding your way back home.` |
| `summary` | Hero paragraph (2–3 sentences) |
| `insideLine` | `2 small art prints, a postcard, a bookmark, a letter` |
| `cover` / `coverAlt` | `/assets/mail_club_december_cover_v2.webp` / description of the collage |
| `shipsNote` | Optional, e.g. `Posted in the first week of December` |
| `includes[]` | `{ name, kind, line, image }` for each piece |
| `letterTitle` / `letterIntro` | Heading and intro for the letter section |
| `letterPreview` | How many paragraphs to show on the site (usually `4`) |
| `letter[]` | The letter after "Dear you,", one paragraph per entry, ending with the sign-off and P.S. |
| `faq[]` | Optional questions for this edition only |

### Edition history

| Month | Theme | Pieces | Cover |
|---|---|---|---|
| **December 2026** (current) | *All Roads Lead Home* | A Little Way Back (small art print, paw prints) · Where the Heart Returns (small art print, penguin) · A Song Called Us (postcard, snow angels) · A Little More Together (bookmark, snowman family) · Just for You (letter) | `mail_club_december_cover_v2.webp`. Known issues: the subtitle says "the way back home", "where the heart returns" appears twice, and the letter text is AI nonsense. Replace with `_v3` |
| **November 2026** | *The Art of Doing Nothing* | Sleepy ginger cat postcard · Ivy-covered window bookmark · November calendar · Three art stamps · A personal letter | `mail_club_cover.webp` |

*Add a row here every month.*

---

## 5. Monthly checklist: launching a new Mail Club

Example below uses **January 2027**. Swap in your month.

### A. Prepare (you)
1. Decide the **theme**, a one-line **message**, and each piece's **name** and **type** (postcard, bookmark, art print…).
2. Photograph each piece on a plain, light background. **Square is best** (1200×1200 or larger); tall or wide is fine because the page shows pieces whole.
3. Write the **letter** (a PDF is fine).

### B. Images (you, or ask the AI)
1. Copy the photos into `public/assets/` named `mc_jan_<piece>.png` (e.g. `mc_jan_postcard.png`, `mc_jan_bookmark.png`, `mc_jan_letter.png`).
2. Make the cover collage (prompt in [§6.2](#62-prompt-for-the-cover-collage-image-ai)) and save it as `public/assets/mail_club_january_cover.png`.
3. Run:
   ```
   npm run optimize:images
   ```
4. Check every new `.webp` is under about 300 KB:
   ```
   ls -la public/assets/*jan*
   ```
5. If the letter is a PDF, the AI can render page 1 to an image and crop it square into `mc_jan_letter.webp`.

### C. Code (ask the AI using the prompt in [§6.1](#61-prompt-for-an-ai-coding-assistant-to-add-a-new-edition))
1. Add a new edition object at the **top** of `MAIL_CLUB_EDITIONS` in `src/lib/products.ts`, with a new `slug`, `edition` and `id`.
2. Update `src/test/mail-club.test.ts`: the expected current slug and the list of editions.
3. Run `npm test` and `npm run build`.
4. Commit **only** the code and the `.webp` files, then push to `master`.

### D. Go live (you, in Admin)
1. **Admin → Stock:** set the number of copies for "January Mail Club". Orders open at ₹299 immediately.
2. Decide on older editions: keep their copies to keep selling them, or set them to 0.
3. Post on Instagram.

---

## 6. Prompt templates

### 6.1 Prompt for an AI coding assistant to add a new edition
Copy, fill in the `<…>` parts, attach the photos and letter:

```
Read docs/PROJECT_GUIDE.md first and follow its rules.

Launch the <MONTH YEAR> Mail Club as the new current edition. Keep all older editions
orderable through the switcher. Price: ₹299.

Theme: <THEME>
Message (one line): <MESSAGE>
Description / mood (use it for the summary and piece descriptions): <PASTE YOUR CAPTION OR NOTES>

Pieces (name — type — what it shows):
1. <Name> — <type, e.g. postcard> — <what's painted>
2. <Name> — <type> — <…>
3. ...
N. <Name> — personal letter — (letter attached as <file>)

Photos are in <public/assets/ or src/assets/> as mc_<mon>_*.png. Cover: <file, or "make a temporary collage">.

Please:
- Move the photos into public/assets/ if needed, then run `npm run optimize:images`
- Render/crop the letter to mc_<mon>_letter.webp if it's a PDF
- Add the edition at the top of MAIL_CLUB_EDITIONS; put the letter text in `letter`
- Update the tests and the edition history table in this guide
- Run npm test and npm run build
- Commit only the Mail Club code and the .webp files (not the originals, and not any unrelated
  uncommitted work), then push to master
```

### 6.2 Prompt for the cover collage (image AI)
Use a tool that **edits your uploaded photos** (ChatGPT image editing, Gemini, Canva Magic Edit), not one that only generates from text. Attach every piece's photo.

```
Create a square 1:1 promotional collage (2048 × 2048 px) for a handmade art mail club, using the
<N> photos I've attached. Use my photos exactly as they are — do NOT redraw, repaint, restyle or
regenerate the artwork inside them. Only arrange them and design the background, frames and text.

BACKGROUND
- A soft, dreamy, out-of-focus <SEASON> flat-lay in <COLOUR MOOD, e.g. "warm autumn creams and
  rust" / "snowy whites, icy blue and cream">, gentle bokeh, cosy props blurred in the corners.
  Low contrast so the pieces stand out.

LAYOUT (scrapbook / mood-board)
- Each photo is a printed photo with a thin white border and a soft shadow, slightly rotated
  (1–3°), held at the top with a strip of pastel washi tape (alternate soft pink and <second colour>).
- Top centre, elegant handwritten script: "Mail Club"
- Below, wide-spaced uppercase serif/typewriter: "<MONTH> <YEAR>"
- Below, small lowercase pink typewriter: "<theme in lowercase>"
- Place the pieces: <describe where each goes, e.g. "centre: the letter, largest, overlapping a
  kraft envelope; top-left: …">
- Each piece has ONE label in a casual handwritten marker font with a small curved arrow pointing
  at it: <list "piece → label">. Do not repeat any label.

STYLE
- Warm, gentle, handmade, nostalgic — a stationery shop's Instagram post.
- All text crisp and spelled exactly as written. No other text, logos or watermarks.
- For the letter, show my attached letter photo as-is (do not invent handwriting).
- ~5% breathing room at the edges; nothing cut off.
```

**Before using the result, check:** every label is spelled right and appears once, the subtitle matches the theme, the letter isn't nonsense text, and the artwork wasn't repainted. If the AI keeps changing your art, have it make only the background, title and labels with empty taped frames, and put your real photos into the frames in Canva.

### 6.3 Prompt for a new shop piece (not Mail Club)
```
Read docs/PROJECT_GUIDE.md. Add a new <bookmark/postcard> called "<Name>" at ₹<price>, collection
"<Everyday/Gift/…>". Photo: public/assets/<words>_<bookmark|postcard>.png. Description: <one line>.
Story: <short paragraph>. Run optimize:images, add it to PRODUCTS in src/lib/products.ts
(it's already auto-listed; a written entry gives it a proper name and story), test, build,
and commit only these changes.
```

---

## 7. Common mistakes

| Mistake | What happens | Fix |
|---|---|---|
| Replacing an image under the same filename | Visitors see the old picture for up to a year | Use a new filename (`_v2`) and update the path |
| A Mail Club photo without the `mc_` prefix | It appears in the shop as a separate product | Rename to `mc_<mon>_…` |
| Pointing the code at a `.png` | Slow page (3 MB images) | Always use the `.webp` path |
| Committing the originals in `public/assets/` | About 3 MB each becomes public | Commit only the `.webp` files |
| Forgetting Admin → Stock | The page says "Opening soon" | Set the copies; it opens instantly |
| Making an edition "open" without stock in code | Checkout rejects the order at payment | Always open editions through Admin → Stock |
| Force-pushing or rewriting pushed commits | Breaks Lovable's project history | Only add new commits on top |

---

## 8. Rules for AI assistants

1. **Read this file and `AGENTS.md` before making changes.**
2. **Catalogue:** pieces and Mail Club editions are defined only in `src/lib/products.ts`. Stock lives only in Firestore `listings/{slug}`. Prices are decided only in `createOrder`. Don't add another source of truth.
3. **New Mail Club edition:** add the object at the **top** of `MAIL_CLUB_EDITIONS`, with a unique `id`, `slug` and `edition`. Never edit or remove a past edition's `edition` id, because orders refer to it. Keep past editions orderable unless the user says otherwise.
4. **Images:** put them in `public/assets/` with the naming rules in §3, run `npm run optimize:images`, and reference only the `.webp` files. Never overwrite an existing published filename. Look at every image after creating it (e.g. check the dimensions and view the file).
5. **Text that goes on the site:** use the user's names and wording exactly. If you write copy yourself (summaries, descriptions, FAQs), say so and offer it as a draft.
6. **Git:**
   - Commit only the files that belong to the task. The working tree often contains the user's unrelated unsaved work. Never commit, revert or discard it. If a file contains both, stage only your changes.
   - Never commit `.env`, original PNG/JPEG/PDF files, or `src/assets/` originals.
   - Never force-push or rewrite pushed history (Lovable sync).
   - Commit or push only when asked.
7. **Before committing**, run `npm test` and `npm run build`. Two existing TypeScript errors in `src/lib/offers.ts` were already there before the Mail Club work; don't report them as new.
8. **Going live** requires setting copies in Admin → Stock. Always tell the user to do this; you can't do it from code.
9. **Update this guide** (the edition history table in §4) whenever a new edition is added.
