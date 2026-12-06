/* Renders a client proposal from window.PROPOSALS using ?p=<id> */
(function () {
  "use strict";
  var all = window.PROPOSALS || {};
  var id = new URLSearchParams(location.search).get("p") || "";
  var P = Object.prototype.hasOwnProperty.call(all, id) ? all[id] : null;
  var $ = function (x) { return document.getElementById(x); };
  var money = function (n) { return "$" + Math.round(n).toLocaleString("en-US"); };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function photos(box, list, alt) {
    (list || []).forEach(function (src, i) {
      var a = el("a"); a.href = src; a.target = "_blank"; a.rel = "noopener";
      var img = el("img"); img.src = src; img.loading = "lazy"; img.alt = alt + " " + (i + 1);
      a.appendChild(img); box.appendChild(a);
    });
  }

  if (!P) {
    $("pTitle").textContent = "Proposal not found";
    $("pSummary").textContent = "This link may be incomplete. Please check the link you were sent, or get in touch and we'll resend it.";
    return;
  }

  document.title = P.title + " — Proposal — ArtZ Designs";
  $("pEyebrow").textContent = "Proposal for " + P.client;
  $("pTitle").textContent = P.title;
  $("pSummary").textContent = P.summary || "";
  [["Client", P.client], ["Location", P.location], ["Date", P.date]].forEach(function (f) {
    if (!f[1]) return;
    var d = el("div"); d.appendChild(el("dt", "", f[0])); d.appendChild(el("dd", "", f[1]));
    $("pFacts").appendChild(d);
  });

  // 1. Space + references
  if ((P.space || []).length || (P.references || []).length) {
    $("secSpace").hidden = false;
    photos($("spacePhotos"), P.space, "Your space, photo");
    if ((P.references || []).length) { $("refHead").hidden = false; photos($("refPhotos"), P.references, "Reference"); }
  }

  // 2. 3D model
  if (P.model) {
    $("secModel").hidden = false;
    $("modelViewer").setAttribute("src", P.model);
    if (P.modelNote) $("modelNote").textContent = P.modelNote;
  }

  // 3. Estimate
  var E = P.estimate;
  if (E && (E.lines || []).length) {
    $("secEstimate").hidden = false;
    $("estNote").textContent = E.note || "";
    var groups = [], by = {};
    E.lines.forEach(function (l) {
      var g = l.group || "Other";
      if (!by[g]) { by[g] = []; groups.push(g); }
      by[g].push(l);
    });
    var table = el("table"), subtotal = 0, taxable = 0;
    groups.forEach(function (g) {
      var tb = el("tbody"), sum = 0;
      var hr = el("tr", "g-head"); var th = el("th", "", g); th.colSpan = 2; hr.appendChild(th); tb.appendChild(hr);
      by[g].forEach(function (l) {
        var tr = el("tr"), td = el("td");
        td.appendChild(document.createTextNode(l.item));
        if (l.detail) td.appendChild(el("small", "", l.detail));
        tr.appendChild(td); tr.appendChild(el("td", "amt", money(l.amount)));
        tb.appendChild(tr); sum += l.amount;
      });
      var st = el("tr", "g-sum"); st.appendChild(el("td", "", g + " subtotal")); st.appendChild(el("td", "amt", money(sum)));
      tb.appendChild(st); table.appendChild(tb);
      subtotal += sum; if (g === E.taxOn) taxable += sum;
    });
    var tf = el("tfoot"), total = subtotal;
    function row(label, val, cls) {
      var tr = el("tr", cls || ""); tr.appendChild(el("td", "", label)); tr.appendChild(el("td", "amt", money(val))); tf.appendChild(tr);
    }
    row("Subtotal", subtotal);
    if (E.contingency) { var c = subtotal * E.contingency; row("Contingency (" + Math.round(E.contingency * 100) + "%)", c); total += c; }
    if (E.taxRate) { var t = taxable * E.taxRate; row("Sales tax on " + (E.taxOn || "materials").toLowerCase(), t); total += t; }
    row("Estimated total", total, "total");
    table.appendChild(tf);
    $("estimate").appendChild(table);

    // Simple share-of-cost bar by group
    var bar = el("div", "est-bar"), legend = el("ul", "est-legend");
    groups.forEach(function (g, i) {
      var sum = by[g].reduce(function (a, l) { return a + l.amount; }, 0);
      var s = el("span", "c" + (i % 5)); s.style.flexGrow = sum; s.title = g + ": " + money(sum); bar.appendChild(s);
      var li = el("li"); li.appendChild(el("i", "c" + (i % 5))); li.appendChild(document.createTextNode(g + " " + Math.round(sum / subtotal * 100) + "%"));
      legend.appendChild(li);
    });
    $("estimate").insertBefore(legend, table); $("estimate").insertBefore(bar, legend);
  }

  // 4. Rendering before/after
  var R = P.rendering;
  if (R && R.after) {
    $("secRender").hidden = false;
    if (R.note) $("renderNote").textContent = R.note;
    var cmp = $("compare"), range = cmp.querySelector("input");
    $("cAfter").src = R.after;
    if (R.before) {
      $("cBefore").src = R.before;
      var set = function () { cmp.style.setProperty("--pos", range.value + "%"); };
      range.addEventListener("input", set); set();
    } else {
      cmp.classList.add("single");
    }
    photos($("moreRenders"), R.more, "Rendering");
  }

  // Next step
  if (P.email) {
    $("secNext").hidden = false;
    var subj = encodeURIComponent(P.title + " — " + P.client);
    $("approveBtn").href = "mailto:" + P.email + "?subject=" + encodeURIComponent("Approved: ") + subj +
      "&body=" + encodeURIComponent("Hi! I'd like to move forward with this design.\n\n" + location.href);
    $("changeBtn").href = "mailto:" + P.email + "?subject=" + encodeURIComponent("Changes: ") + subj +
      "&body=" + encodeURIComponent("Hi! A few changes I'd like to see:\n\n\n" + location.href);
  }
})();
