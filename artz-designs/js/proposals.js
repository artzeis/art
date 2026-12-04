/* ==========================================================
   CLIENT PROPOSALS
   Each entry becomes a private-link page:  proposal.html?p=<id>
   e.g. proposal.html?p=sample

   To make one for a client:
   1. Put their photos and your renderings in images/proposals/<id>/
   2. Export your 3D model as .glb (SketchUp, Blender, Rhino, Fusion…)
      and put it in models/
   3. Copy the "sample" block below, change the id and fill it in.
   Links are unlisted (not in the menu, hidden from search engines),
   but anyone who has the link can open it. Use an id that is hard
   to guess, e.g. "rivera-garden-7k2q".
   ========================================================== */
window.PROPOSALS = {
  sample: {
    client: "Sample Client",
    title: "Courtyard Lounge & Planter Screen",
    location: "Your city, State",
    date: "December 2026",
    summary: "A slatted cedar privacy screen with a living planter, a built-in lounge bench and a cedar pergola overhead, turning the narrow courtyard into an outdoor living room.",

    // 1. What the client sent
    space: ["images/landscape/courtyard-planter-screen-build.jpg"],
    references: ["images/landscape/lounge-pergola.jpg", "images/landscape/rose-arbor-bench.jpg"],

    // 2. 3D model (.glb)
    model: "models/sample-pergola-lounge.glb",
    modelNote: "",

    // 3. Cost estimate: amounts in dollars. Lines are grouped by "group".
    estimate: {
      note: "Estimate based on the photos and measurements provided. Final pricing is confirmed after a site visit.",
      lines: [
        { group: "Design & engineering", item: "Concept design & 3D model", amount: 1200 },
        { group: "Design & engineering", item: "Structural engineering & stamped drawings", amount: 1800 },
        { group: "Design & engineering", item: "Permit preparation", detail: "If required by your city", amount: 650 },
        { group: "Materials", item: "Western red cedar: posts, beams & slats", detail: "≈ 420 board ft", amount: 4100 },
        { group: "Materials", item: "Planter box liner, soil & plants", amount: 980 },
        { group: "Materials", item: "Hardware, footings & finish oil", amount: 760 },
        { group: "Fabrication", item: "Shop fabrication & joinery", detail: "≈ 56 hrs", amount: 4480 },
        { group: "Fabrication", item: "Built-in bench & cushions", amount: 1650 },
        { group: "Installation", item: "Delivery & site prep", amount: 600 },
        { group: "Installation", item: "Install crew", detail: "2 people · 3 days", amount: 3360 },
      ],
      contingency: 0.10,   // 10% allowance; set to 0 to hide
      taxRate: 0,          // e.g. 0.0725 for sales tax on materials; 0 hides it
      taxOn: "Materials",  // which group the tax applies to
    },

    // 4. Rendering in their space: "before" = their photo, "after" = your rendering of the same view
    rendering: {
      before: "images/landscape/courtyard-planter-screen-build.jpg",
      after: "images/landscape/courtyard-planter-screen.jpg",
      note: "",
      more: [],   // extra renderings, e.g. ["images/proposals/<id>/night.jpg"]
    },

    // Where Approve / Ask for changes send the client
    email: "hello@artzdesigns.com",
  },
};
