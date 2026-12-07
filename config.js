// =====================================================================
//  SMARTINFRA — settings you can edit
//  After editing on GitHub, click "Commit changes". The live site
//  updates in about a minute.
// =====================================================================
export default {

  // 1) FIREBASE — until you paste real values here, the site runs in DEMO MODE
  //    (sign-in simulated, data stays on each device). Paste the values from Firebase console:
  //    Project settings → General → Your apps → Web app → "SDK setup and configuration" → Config
  //    Replace the whole block between the curly brackets below.
  firebase: {
    apiKey: "PASTE-YOUR-API-KEY",
    authDomain: "PASTE-YOUR-PROJECT.firebaseapp.com",
    projectId: "PASTE-YOUR-PROJECT",
    storageBucket: "PASTE-YOUR-PROJECT.appspot.com",
    messagingSenderId: "PASTE",
    appId: "PASTE"
  },

  // 2) Only emails ending in this domain can use the system.
  allowedDomain: "woxsen.edu.in",

  // 3) Buildings and floors shown in the report form.
  buildings: ["SOT Block", "Law Block", "Tower 5", "Library", "Cafeteria", "Admin Block", "Hostel", "Sports Complex", "Other"],
  floors: ["Ground floor", "1st floor", "2nd floor", "3rd floor", "4th floor", "5th floor", "6th floor", "7th floor", "8th floor", "9th floor", "10th floor"],

  // 4) QR stickers. Each code becomes a sticker on qr.html.
  //    Scanning it opens the report form with this location filled in.
  qrLocations: {
    "T5-616":   { b: "Tower 5",   f: "6th floor", r: "Room 616" },
    "SOT-F302": { b: "SOT Block", f: "3rd floor", r: "Room F302" },
    "LAW-G":    { b: "Law Block", f: "Ground floor", r: "" }        // whole floor: the student types the room
  },

  // 5) Notices shown on the student dashboard (leave the list empty to hide them).
  notices: [
    { title: "QR stickers are live", text: "Scan the SMARTINFRA sticker in Law Block · Ground floor, Tower 5 · Room 616 or SOT Block · Room F302 to report a problem in seconds." }
  ]
};
