/* ==========================================================
   START A PROJECT — inquiry form

   SETUP: paste your form service endpoint below to receive
   submissions (with photos) by email, e.g. a Formspree form URL
   like "https://formspree.io/f/abcdwxyz". Until it is set, the
   form opens the visitor's email app with their answers filled in
   and asks them to attach their photos.
   ========================================================== */
var INQUIRY_ENDPOINT = "";
var INQUIRY_EMAIL = "hello@artzdesigns.com"; // placeholder — replace with your real address

(function () {
  "use strict";
  var form = document.getElementById("inquiry");
  if (!form) return;

  var MAX_PHOTOS = 10, MAX_SIDE = 2000;
  var msg = document.getElementById("formMsg");

  function say(text, kind) {
    msg.textContent = text;
    msg.className = "form-msg" + (kind ? " " + kind : "");
  }

  // Two photo groups: the client's space, and reference / inspiration images
  function Uploader(drop) {
    var input = document.getElementById(drop.dataset.input);
    var thumbs = document.getElementById(drop.dataset.thumbs);
    var self = { files: [], field: input.name };

    function render() {
      thumbs.textContent = "";
      self.files.forEach(function (p, i) {
        var li = document.createElement("li");
        var img = document.createElement("img");
        img.src = p.url; img.alt = "Photo " + (i + 1);
        var rm = document.createElement("button");
        rm.type = "button"; rm.className = "rm";
        rm.setAttribute("aria-label", "Remove photo " + (i + 1));
        rm.textContent = "×";
        rm.addEventListener("click", function () {
          URL.revokeObjectURL(p.url);
          self.files.splice(i, 1);
          render();
        });
        li.appendChild(img); li.appendChild(rm);
        thumbs.appendChild(li);
      });
      drop.classList.toggle("has-photos", self.files.length > 0);
    }
    function add(list) {
      var added = 0;
      Array.prototype.forEach.call(list, function (f) {
        if (!/^image\//.test(f.type) || self.files.length >= MAX_PHOTOS) return;
        self.files.push({ file: f, url: URL.createObjectURL(f) });
        added++;
      });
      if (list.length > added && self.files.length >= MAX_PHOTOS) say("Up to " + MAX_PHOTOS + " photos can be added here.", "warn");
      else say("");
      render();
    }
    self.clear = function () {
      self.files.forEach(function (p) { URL.revokeObjectURL(p.url); });
      self.files = []; render();
    };

    input.addEventListener("change", function () { add(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
    });
    drop.addEventListener("drop", function (e) { if (e.dataTransfer) add(e.dataTransfer.files); });
    return self;
  }
  var groups = Array.prototype.map.call(form.querySelectorAll(".drop[data-input]"), Uploader);
  var space = groups[0], refs = groups[1] || { files: [] };

  // Shrink large phone photos before upload (keeps submissions fast and under size limits)
  function shrink(file) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        if (s === 1 && file.size < 2.5e6) return resolve(file);
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) {
          resolve(b ? new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file);
        }, "image/jpeg", 0.85);
      };
      img.onerror = function () { resolve(file); };
      img.src = URL.createObjectURL(file);
    });
  }

  function summary(fd) {
    var lines = [
      "Project type: " + (fd.get("project_type") || "-"),
      "Location: " + (fd.get("location") || "-"),
      "Budget: " + (fd.get("budget") || "-"),
      "Timeline: " + (fd.get("timeline") || "-"),
      "", "What I'd like created:", fd.get("description") || "", "",
      "Name: " + fd.get("name"), "Email: " + fd.get("email"), "Phone: " + (fd.get("phone") || "-"),
    ];
    return lines.join("\n");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!form.checkValidity()) {
      var bad = form.querySelector(":invalid");
      say("Please fill in the highlighted fields.", "warn");
      form.classList.add("tried");
      if (bad) bad.focus();
      return;
    }
    var fd = new FormData(form);
    groups.forEach(function (g) { fd.delete(g.field); });
    var btn = form.querySelector(".submit");

    if (!INQUIRY_ENDPOINT) {
      var n = space.files.length, r = refs.files.length;
      var att = [];
      if (n) att.push(n + " photo" + (n > 1 ? "s" : "") + " of the space");
      if (r) att.push(r + " reference photo" + (r > 1 ? "s" : ""));
      var body = summary(fd) + (att.length ? "\n\n(I'll attach " + att.join(" and ") + " to this email.)" : "");
      window.location.href = "mailto:" + INQUIRY_EMAIL +
        "?subject=" + encodeURIComponent("New project: " + (fd.get("project_type") || "inquiry") + " — " + fd.get("name")) +
        "&body=" + encodeURIComponent(body);
      say(n + r ? "Your email app should open with your details filled in. Please attach your photos there before sending." :
          "Your email app should open with your details filled in.", "ok");
      return;
    }

    btn.disabled = true;
    say("Sending…");
    var jobs = [];
    groups.forEach(function (g) {
      g.files.forEach(function (p) { jobs.push(shrink(p.file).then(function (f) { return [g.field, f]; })); });
    });
    Promise.all(jobs).then(function (files) {
      files.forEach(function (x) { fd.append(x[0], x[1], x[1].name); });
      fd.append("_subject", "New project: " + (fd.get("project_type") || "inquiry") + " — " + fd.get("name"));
      return fetch(INQUIRY_ENDPOINT, { method: "POST", body: fd, headers: { Accept: "application/json" } });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      form.reset(); groups.forEach(function (g) { g.clear(); });
      form.classList.remove("tried");
      say("Thank you! Your project details were sent. We'll be in touch soon.", "ok");
    }).catch(function () {
      say("Something went wrong sending the form. Please try again, or email " + INQUIRY_EMAIL + ".", "warn");
    }).then(function () { btn.disabled = false; });
  });
})();
