# Brucipe — setup guide

Brucipe is a shared recipe book. Anyone can browse public recipes. With an account, people can add their own recipes (public or private), save other cooks' recipes, build grocery lists and keep a purchase history.

It runs on two free services:
- **Supabase** handles logins, the database and photo storage.
- **Netlify** hosts the website.

Setup takes about 30 minutes. You don't need to install anything.

## What's in this folder

| File | What it is |
|---|---|
| `index.html`, `app.js`, `style.css` | The website |
| `config.js` | Where you paste your Supabase address and key (step 3) |
| `supabase/schema.sql` | Creates the database tables, access rules and photo storage (step 2) |
| `supabase/functions/import-recipe/index.ts` | The "fill in from a link" feature (step 4) |
| `migrate.html` + `migrate/` | One-time import of your 3 recipes from the Claude version (step 8) |
| `icon*.png`, `icon.svg`, `manifest.webmanifest` | App icon for "Add to Home Screen" |

---

## 1. Create a Supabase project
1. Go to **supabase.com** and sign up for free. Signing in with GitHub or email both work.
2. Click **New project**.
   - Name it `brucipe`.
   - Set a database password and save it somewhere safe.
   - Pick the region closest to you, for example **East US (Ohio)**.
3. Wait about 2 minutes for the project to start.

## 2. Create the database
1. In the left menu, open **SQL Editor**, then click **New query**.
2. Open `supabase/schema.sql`, copy everything in it, paste it into the editor and click **Run**.
3. You should see "Success. No rows returned".

## 3. Connect the website to Supabase
1. In Supabase, go to **Project Settings → API**. On some newer dashboards this page is called **Data API** and **API Keys**.
2. Copy the **Project URL** and the **anon public** key.
3. Open `config.js` in any text editor (TextEdit or Notepad works) and replace the two placeholder values:
   ```js
   url: "https://abcdefgh.supabase.co",
   anonKey: "eyJhbGciOi…",
   ```
   The anon key is safe to make public. The access rules from step 2 decide who can see and change what.

## 4. Turn on "fill in from a link"
1. In Supabase, open **Edge Functions**, click **Deploy a new function** and choose **Via Editor**.
2. Name it exactly `import-recipe`.
3. Delete the sample code, paste in everything from `supabase/functions/import-recipe/index.ts`, and click **Deploy**.
4. Leave **Verify JWT** on, which is the default. That way only logged-in people can use the import.

This works with most recipe sites, such as AllRecipes, NYT Cooking, Simply Recipes, Maangchi, BBC Good Food and 만개의레시피. Those sites embed the recipe data in the page, and the function reads it and copies the main photo. No AI is involved, so it costs nothing. If a site doesn't work, people can use **Or paste recipe text** instead.

## 5. Put the website online (Netlify)
1. Go to **app.netlify.com/drop** and create a free account.
2. Drag this whole `brucipe` folder onto the page.
3. You'll get an address like `https://brucipe-1234.netlify.app`.
4. To get a nicer address: **Site configuration → Change site name**, for example `brucipe` gives `brucipe.netlify.app`.

To update the site later, open your site in Netlify, go to **Deploys** and drag the folder in again.

## 6. Tell Supabase your website address
1. In Supabase, open **Authentication → URL Configuration**.
2. Set **Site URL** to your Netlify address.
3. Add the same address under **Redirect URLs**.

The links in sign-up and password-reset emails depend on this.

## 7. Email for sign-ups (important)
Supabase's built-in email only delivers to members of your own Supabase team, and it's limited to a few emails per hour. For other people to sign up, choose one of these:

- **Quick start:** go to **Authentication → Sign In / Providers → Email** and turn off **Confirm email**. People can sign up and log in right away. Password-reset emails still won't reach people outside your team.
- **Proper setup (recommended before sharing widely):** create a free account at **resend.com** (3,000 emails/month free). Then in Supabase, go to **Authentication → Emails → SMTP Settings**, turn on custom SMTP and enter Resend's details. Confirmation and password-reset emails will then work for everyone.

## 8. Create your account and bring over your recipes
1. Open your website, tap **Log in → New here? Create an account** and sign up.
2. Make yourself the admin, which lets you pin a recipe to the spotlight. In Supabase's **SQL Editor**, run this with your own email:
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. While logged in, open `https://YOUR-SITE.netlify.app/migrate.html` and tap **Import my recipes**.
   - This copies Turkish Pasta, Tuna Mayo Udon and Kimchi Jjigae, with their photos, into your account.
   - It skips any recipe that's already there, so running it twice is safe.

## 9. Use it like an app
On your phone, open the website and add it to your home screen:
- **iPhone:** in Safari, tap **Share → Add to Home Screen**.
- **Android:** in Chrome, tap **⋮ → Add to Home screen**.

It opens full screen with the Brucipe icon.

---

## How it works

**Who sees what**
- Public recipes are visible to everyone, including people who aren't logged in.
- Private (🔒) recipes are visible only to their owner.
- Grocery lists, saved (♥) recipes and purchase history are private to each person.
- People can only edit or delete their own recipes.

**Spotlight**
- The home page features one public recipe and its cook each day, rotating automatically and favoring recipes with photos.
- As admin, you can open any public recipe and tap **Feature in spotlight** to pin it. Tap **Remove from spotlight** to go back to the daily rotation.

**Removing problem content**
- In Supabase **Table Editor → recipes**, you can delete any recipe. Deleting a person in **Authentication → Users** removes everything they created.

**Free-tier limits**
- Up to 50,000 users, 500 MB of database storage and 1 GB of photos.
- Photos are shrunk before upload, so 1 GB holds roughly 3,000–5,000 recipe photos.
- On the free plan, Supabase pauses a project after a week with no visits. Click **Restore** in the dashboard to wake it.

**Ideas for later**
- Google sign-in, enabled under **Authentication → Providers → Google**. This needs a free Google Cloud setup.
- Korean/English recipe translation, using an AI service with your own API key.
- Likes and comments on recipes.
