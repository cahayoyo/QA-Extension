# Feature List - QA Linkreator Extension

Date: 13 November 2026
Status: brainstorming, not final
Target browsers: Brave and Chrome
Context: manual QA of the Linkreator website

---

## 1. First version

| Feature | Purpose | Example while testing |
|---|---|---|
| Page identity badge | Shows a small label in the corner: production or staging, version, and the signed-in account. | When reporting a bug, you immediately know it came from staging and a seller account, not a buyer. |
| Error recorder | Saves error messages that happen behind the scenes, the ones usually only visible through DevTools. | The pay button fails, and the extension already holds the error message. |
| Screenshot marker | Takes a screen capture, then lets you draw arrows, boxes, and text, and blur sensitive areas. | Point at the misplaced button without a long explanation. |
| Step recorder | Records the last 50 steps: pages opened, buttons clicked, inputs typed. Passwords are masked. | You forget the reproduction order, so you check the log. |
| Auto-filled report form | Prepares a report already filled with module, steps, result, environment, and images. | No blank page; just complete a few fields and copy. |
| Evidence pack | Bundles the report, images, errors, and steps into one zip file. | Send one file to the developer or attach it to a ticket. |

## 2. Later versions

| Feature | Purpose | Example while testing |
|---|---|---|
| Test account switcher | Stores several test accounts and switches with one click, without signing in again. | Check out as a buyer, then switch back to seller without typing a password. |
| Dummy data filler | Fills forms with sample Indonesian data automatically. | Create 10 dummy products without inventing names and WhatsApp numbers. |
| Element picker | Click one element and the extension gives its "address". | Prepare automation later without digging through HTML. |
| Checklist | A list of items to test per module, with pass or fail status. | Nothing is missed during pre-release regression. |
| Viewport mirror | Views the website at phone, tablet, and laptop sizes without resizing the browser window. | Check that the landing page still looks right on a phone screen. |

## 3. Not building

| Feature | Reason |
|---|---|
| Continuous video recording | Large files and a risk of storing buyer data. |
| Automatic payment | Touches real money. |
| Open every page automatically | Many pages require login, so the results would be misleading. |
| Full automation system | That is Playwright's job, not an extension's. |

## 4. Undecided

| Item | Options |
|---|---|
| Bug report destination | Copy and paste manually, or send directly to Google Sheets |
| Report format | Must follow the team's existing template; a sample is needed |
| Test accounts | The daily persona list needs confirmation |
| Admin access | Needs Cloudflare Access permission, or admin is out of scope |

## 5. Risk notes

1. The account switcher stores sign-in cookies in the browser. Test accounts only, never production accounts.
2. Buyer data and money amounts must be blurred before a screenshot leaves the computer.
3. No automatic upload to any server without consent.
