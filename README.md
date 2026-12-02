# HairGO — GitHub Pages + Supabase starter

A responsive hairstyle gallery with:
- Top 10 hairstyle cards, sorted by the admin's rank (1 appears first)
- A featured “Best Hairstyle” section
- Search across hairstyle name, category and description
- Automatic category filter chips
- Admin sign-in and photo/video upload
- Delete controls in the admin panel
- Supabase Row Level Security and Storage policies that allow writes only for:
  - `uk7186979@gmail.com`
  - `xyz970440@gmail.com`

## 1. Create the Supabase project

On the project screen shown in your screenshot:
- Organization: HairGO
- Project name: HairGO
- Region: Asia-Pacific is a sensible choice for Pakistan
- Keep **Enable Data API** checked
- Leave “Grant API access to new tables automatically” unchecked
- Leave “Enable RLS on new tables automatically” unchecked; the SQL script below enables RLS explicitly
- GitHub connection is optional
- Save the database password privately. Never put it in this website or GitHub.

Create the project.

## 2. Create database and secure media storage

1. Open the new project in Supabase.
2. Go to **SQL Editor** and create a new query.
3. Open `supabase.sql`, copy all of it, paste it into the SQL Editor, and run it.
4. The script creates the `hairstyles` table, enables Row Level Security (RLS), creates the `hairgo-media` public media bucket, and adds policies. Public users can view published hairstyles; only the two listed admins can write or delete database rows and media files.

The uploaded hairstyle media is intended to be public on the public website. Do not upload private or sensitive photos/videos.

## 3. Add the two admin accounts

In Supabase, open **Authentication → Users** and add these two users manually:
- `uk7186979@gmail.com`
- `xyz970440@gmail.com`

Set a password for each account and complete any email confirmation required by your project. There is no sign-up form on the HairGO website. For extra protection, turn off public sign-ups in the Supabase Auth settings. Even if another user account is created, the database and Storage policies still reject write operations from any other email.

## 4. Connect the website to Supabase

1. In Supabase, find your **Project URL** and the **Publishable key** (a legacy `anon` key also works).
2. Open `supabase-config.js` and replace the two placeholder values:

```js
window.HAIRGO_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
};
```

Use the public publishable/anon key only. **Never** use the `service_role` or secret key in frontend code; those keys bypass Row Level Security.

## 5. Publish on GitHub Pages

1. Create a GitHub repository, for example `hairgo`.
2. Upload `index.html`, `styles.css`, `app.js`, `supabase-config.js`, `supabase.sql`, and `README.md` to the repository's root.
3. Open **Settings → Pages**.
4. Under Build and deployment, choose **Deploy from a branch**, select `main` and `/(root)`, then save.
5. Open the GitHub Pages URL after deployment.

## 6. Use the site

- Visitors can search by hairstyle name, category, or description and filter by category.
- Click **Admin login**, sign in with one of the two approved accounts, then upload a photo/video.
- Give each hairstyle a rank from 1–100. The 10 lowest rank numbers appear first in the Top 10 list.
- Tick “Set this as the Best Hairstyle” to feature it at the top. The previous featured hairstyle is unfeatured when a new one is selected.

## Notes

- This is a static frontend; Supabase provides authentication, database, and media storage.
- The Supabase publishable/anon key is expected to be visible in a browser. Security comes from RLS and Storage policies, not from hiding that key.
- The media bucket is public so visitors can view the images/videos. Admin-only restrictions apply to upload, update and delete operations.
- Current upload limit is 50 MB per file. Allowed formats: JPG, PNG, WEBP, GIF, MP4, WEBM and MOV.
- The browser-side admin email check only controls what the page displays. The real security boundary is the SQL policies enforced by Supabase.
