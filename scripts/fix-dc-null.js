const fs = require("fs");
let dc = fs.readFileSync("src/components/dashboard/DashboardClient.tsx", "utf8");
dc = dc.replace(
  `  // Load real posts and drafts for user
  React.useEffect(() => {
    if (!currentUser?.id) return;
    let active = true;
    async function loadUserPosts() {
      try {
        const uid = currentUser.id;`,
  `  // Load real posts and drafts for user
  React.useEffect(() => {
    const uid = currentUser?.id;
    if (!uid) return;
    let active = true;
    async function loadUserPosts() {
      try {`
);
fs.writeFileSync("src/components/dashboard/DashboardClient.tsx", dc, "utf8");
console.log("Fixed uid scoping");
