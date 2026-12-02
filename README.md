# HairGO — Pinterest-inspired hairstyle board

HairGO is a responsive, image-first hairstyle discovery website with a Pinterest-style masonry feed and a private admin studio.

## Public website
- Masonry photo/video gallery inspired by Pinterest.
- Search hairstyles by name, category, or description.
- Category filters: Curly, Wavy, Straight, Short hair, Long hair, Layers, Braids, Bangs, Bridal, plus categories added by admins.
- Featured HairGO favourite chosen by an admin.
- Save / Saved feature stored in each visitor's browser.
- Detail popup for each hairstyle.
- Responsive layout for phones, tablets, and desktop.

## Private admin studio
Only these two email accounts can manage HairGO content:
- uk7186979@gmail.com
- xyz970440@gmail.com

Admins can upload images and videos, set a title/category/description/rank, feature one favourite, and delete pins. There is no public sign-up in the website. Actual write access is enforced by Supabase Row Level Security and Storage policies, not just the visible admin button.

## 1. Create Supabase project
Choose the HairGO organization, name the project HairGO, and select Asia-Pacific. Keep Enable Data API checked. Leave automatic API access and automatic RLS options unchecked; the SQL script below creates explicit policies. Keep the database password private.

## 2. Run the SQL
Open Supabase Dashboard → SQL Editor. Copy all of supabase.sql from this repository, paste it into a new query, and run it. It creates the hairstyles table, enables RLS, creates the public hairgo-media bucket, and restricts database and storage writes to the two approved email addresses.

Gallery media is public so visitors can see the hairstyle pins. Do not upload private or sensitive images or videos.

## 3. Create admin users
In Supabase Dashboard → Authentication → Users, create:
- uk7186979@gmail.com
- xyz970440@gmail.com

Set a password for each account. Turn off public sign-ups in Supabase Auth settings. Do not add any other account as an admin.

## 4. Connect this website to Supabase
In Supabase, copy the Project URL and Publishable key (or legacy anon key). Open supabase-config.js and replace the two placeholder values:
- SUPABASE_URL: your project URL, for example https://YOUR-PROJECT-REF.supabase.co
- SUPABASE_ANON_KEY: your publishable/anon key

Never put a Supabase secret key or service_role key into browser code or GitHub. The public publishable/anon key is intended for browser use; RLS policies protect writes.

## 5. Deploy to Cloudflare Pages
Push the repository to Cloudflare Pages using these static-site settings:
- Production branch: main
- Framework preset: None
- Build command: leave blank
- Build output directory: .
- Root directory: leave blank

Cloudflare will assign a pages.dev URL using the project name, if available.

## 6. Upload hairstyles
Open the deployed website and select Admin. Sign in with one of the approved Gmail accounts. Add a title, category, rank, optional description, then upload a JPG, PNG, WEBP, GIF, MP4, WEBM, or MOV file up to 50 MB. Lower rank numbers appear first. The first ten pins receive Top badges. Select the favourite checkbox to feature a style at the top of the page.

The Saved list is local to each visitor's browser and is not synced between devices or accounts.

## Important notes
- This is a static frontend; Supabase provides authentication, database, and media storage.
- Browser-side email checks only control the visible admin interface. Database RLS and Storage policies enforce actual permissions.
- Keep the Supabase database password and any secret/service_role key private.