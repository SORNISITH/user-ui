const S = JSON.parse(document.getElementById("settings").textContent)
const $ = (id) => document.getElementById(id)
// Numbers stay: Texts {"The file has # pages": "..."} fits every number.
const t = (text) => {
  if (S.texts[text]) return S.texts[text]
  const numbers = text.match(/\d+/g) || [], found = S.texts[text.replace(/\d+/g, "#")]
  return found ? found.replace(/#/g, () => numbers.shift()) : text
}
for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.textContent)
for (const e of document.querySelectorAll("input[aria-label],select[aria-label],.q")) e.ariaLabel = t(e.ariaLabel)
for (const e of document.querySelectorAll("input[placeholder]")) e.placeholder = t(e.placeholder)
const make = (tag, text, name) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (name) e.className = name; return e }
const say = (message) => { const e = document.querySelector("dialog[open] .error") || $("error"); e.textContent = message ? t(message) : ""; if (message) e.scrollIntoView({ block: "center" }) }

async function api(method, path, body, from = S.api) {
  const form = body instanceof FormData
  let r
  try {
    r = await fetch(from + path, { method, headers: form ? { Accept: "application/json" } : { "Content-Type": "application/json", Accept: "application/json" }, body: form ? body : body && JSON.stringify(body) })
  } catch { throw new Error("No connection, try again.") }
  if (r.ok && !(r.headers.get("Content-Type") || "").includes("json")) return r.blob()
  const data = await r.json().catch(() => ({}))
  if (r.status == 401) { navigator.userActivation?.isActive ? location.href = S.login : location.replace(S.login); // without a click: "back" must not come here again
    throw new Error("Please sign in.") }
  if (!r.ok) throw Object.assign(new Error(data.error || "Something went wrong, try again."), { status: r.status })
  if (method != "GET") document.dispatchEvent(new Event("nz-saved")) // for the bell of notify-api
  return data
}

// press: one click, one request; errors go to the page.
const press = (e, fn) => {
  const kind = e.tagName == "FORM" ? "submit" : e.tagName == "INPUT" ? "change" : "click"
  e.addEventListener(kind, async (event) => {
    event.preventDefault()
    const button = e.tagName == "FORM" ? e.querySelector(".main") : e
    if (button.disabled) return
    button.disabled = true
    say("")
    try { await fn() } catch (error) { say(error.message) }
    button.disabled = false
  })
}

$("error").onclick = () => say("")
const cell = (name, ...inside) => { const e = make("td", null, name); e.append(...inside); return e }

const FIELDS = { first_name: "First name", last_name: "Last name", display_name: "Display name", phone: "Phone", birthday: "Birthday", gender: "Gender", photo: "Photo", cover: "Cover", bio: "About me", language: "Language", time_zone: "Time zone" }
const label = (name) => t(FIELDS[name] || name) == name ? (name[0].toUpperCase() + name.slice(1)).replace(/_/g, " ") : t(FIELDS[name] || name)
const picture = (photo) => !photo ? "" : /^(https:|\/)/.test(photo) ? photo : S.files ? S.files + "/" + encodeURIComponent(photo) : ""
const letters = (u) => ((u.display_name || [u.first_name, u.last_name].filter(Boolean).join(" ") || "?").trim().split(/\s+/).map((w) => [...w][0]).slice(0, 2).join("")).toUpperCase()
const face = (box, u) => {
  const src = picture(u.photo), image = make("img")
  box.textContent = letters(u)
  if (src) { image.alt = ""; image.onload = () => box.replaceChildren(image); image.src = src }
}

// form: one input for each field, in groups; read gives the values back.
function form(box, u, prefix) {
  const input = (name, value, text) => {
    const wrap = make("label", null, "edit"), long = name == "bio" || value.length > 120, e = make(long ? "textarea" : "input")
    e.id = prefix + name; e.name = name; e.value = value; e.placeholder = t("Add")
    if (long) e.rows = 3
    Object.assign(e, { phone: { type: "tel", autocomplete: "tel" }, birthday: { type: "date" }, first_name: { autocomplete: "given-name" }, last_name: { autocomplete: "family-name" } }[name] || {})
    wrap.append(make("span", text), e)
    return wrap
  }
  const group = (title, inputs) => { const s = make("section"), h = make("h2", t(title)); s.append(h, ...inputs); return s }
  const known = (...names) => names.map((n) => input(n, u[n], label(n))), own = Object.keys(u.fields || {}).sort().map((n) => input("fields." + n, u.fields[n], label(n)))
  box.replaceChildren(group("Name and phone", known("display_name", "first_name", "last_name", "phone")), group("Optional", [...known("birthday", "gender", "bio"), ...own, ...known("language", "time_zone")]))
  return () => {
    const out = { fields: {} }
    for (const e of box.closest("form").querySelectorAll("[name]")) if (e.name.startsWith("fields.")) out.fields[e.name.slice(7)] = e.value; else out[e.name] = e.value
    return out
  }
}

if (S.mode == "me") me()
else if (S.mode == "checks") {
  const q = new URLSearchParams(location.search).get("q")
  if (q) { $("q").value = q; $("which").value = "" }
  press($("find"), () => checks())
  $("which").onchange = () => checks().catch((error) => say(error.message))
  checks().catch((error) => say(error.message))
}
else admin()

// upload: saves a picture and returns its ID.
async function upload(file, name) {
  const body = new FormData()
  body.append("file", file)
  return (await api("POST", "?public=" + (S.public.includes(name) ? 1 : 0), body, S.files)).id
}

async function places(u) {
  const form = $("place_form").elements, keys = ["label", "name", "phone", "line", "village", "commune", "district", "province", "country"]
  let open, point = ""
  const mark = (at) => {
    point = at || ""
    if (!S.map_url) return
    const a = make("a", t("See it on the map")), no = make("button", t("Remove"))
    a.href = "https://www.google.com/maps?q=" + encodeURIComponent(point); a.target = "_blank"; a.rel = "noopener noreferrer"
    no.type = "button"; no.onclick = () => mark("")
    $("where").replaceChildren(...(point ? [a, " ", no] : []))
  }
  if (S.map_url) {
    $("pin").textContent = "📍 " + t("Pin location")
    press($("pin"), async () => { const { pick } = await import(S.map_url); mark(await pick({ point }) || point) })
  }
  const edit = (a) => {
    open = a
    mark(a.map)
    for (const k of keys) {
      if (k == "province" && a[k] && form[k].options && ![...form[k].options].some((o) => o.value == a[k])) form[k].add(new Option(a[k], a[k]))
      form[k].value = a[k] ?? (k == "country" ? "Cambodia" : "")
    }
    form.default.checked = !!a.default
    $("place_delete").hidden = !a.id
    $("place").querySelector(".error").textContent = ""
    $("place").showModal()
  }
  const load = async () => {
    const list = await api("GET", "", undefined, S.addresses)
    $("no_place").hidden = list.length > 0
    $("places").replaceChildren(...list.map((a) => {
      const box = make("button", null, "address"); box.type = "button"
      box.append(make("b", a.label || a.name), make("span", [a.name, a.phone].join(", ")), make("span", [a.line, a.village, a.commune, a.district, t(a.province), a.country].filter(Boolean).join(", ")))
      if (a.map) box.append(make("small", "📍 " + t("Pinned on the map")))
      if (a.default) box.append(make("i", t("Used first"), "ok"))
      box.onclick = () => edit(a)
      return box
    }))
  }
  $("add").onclick = () => edit({ name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.display_name, phone: u.phone })
  $("place_close").onclick = () => $("place").close()
  press($("place_form"), async () => {
    const body = { postal_code: open.postal_code || "", map: point, default: form.default.checked }
    for (const k of keys) body[k] = form[k].value
    await api(open.id ? "PUT" : "POST", open.id ? "/" + open.id : "", body, S.addresses)
    $("place").close()
    await load()
  })
  press($("place_delete"), async () => { if (!confirm(t("Delete this address?"))) return; await api("DELETE", "/" + open.id, undefined, S.addresses); $("place").close(); await load() })
  await load()
}

const kinds = { id_card: "ID card", passport: "Passport", business: "Business license" }
const shots = { id_card: ["Front of the card", "Back of the card", "Photo of you, holding the document"], passport: ["Page with your photo", "Photo of you, holding the document"] }
const genders = { male: "Male", female: "Female" }
const shotsOf = (kind) => shots[kind] || ["Document"]

async function verify(u, passed) {
  const form = $("ask").elements, back = new URLSearchParams(location.search).get("back")
  const show = (c) => {
    $("check_state").textContent = c.status == "passed" ? t("You have the badge. Everybody sees it next to your name.") : c.status == "waiting" ? t("We look at your documents. You can send new ones.") : c.status == "refused" ? t("We could not accept it:") + " " + c.reason : ""
    document.querySelector("#check .offer").hidden = !c.status
    document.querySelector("#check .ok-badge").hidden = c.status != "passed"
    if (c.status == "passed") passed()
    // back: another page needs the document, so it is not optional now.
    $("free").hidden = !!back || c.status == "passed"
    $("ask").hidden = c.status == "passed" || !back
    $("apply_box").hidden = c.status == "passed" || !$("ask").hidden
    $("safe").textContent = t(c.keep ? "Only our staff sees them. We keep them encrypted until you delete your account." : "Only our staff sees them. They are encrypted, and deleted after we have looked at them.")
    form.kind.replaceChildren(...c.kinds.map((k) => new Option(t(kinds[k] || k), k)))
    form.name.value = [u.first_name, u.last_name].filter(Boolean).join(" ")
    draw()
  }
  const draw = () => $("shots").replaceChildren(...shotsOf(form.kind.value).map((text, i, all) => {
    const label = make("label", null, "drop"), room = make("span", null, "room"), input = make("input")
    Object.assign(input, { type: "file", name: "file", required: true, accept: "image/jpeg,image/png,image/webp" })
    room.append(make("small", t("Drop a picture here, or press to choose")))
    label.append(make("span", t(text)), room, input)
    // The last picture is the face, there is nothing to read.
    if (S.read_id && i < all.length - 1) input.onchange = () => { if (!i) person = null; scan(input.files[0]) }
    return label
  }))
  $("apply").onclick = () => { $("ask").hidden = false; $("apply_box").hidden = true; form.kind.focus() }
  form.kind.onchange = () => { person = null; $("found").textContent = ""; draw() }
  form.name.oninput = () => { typed = true }
  // scan: reads the card, so the user writes less; it is never needed.
  let person = null, typed = false, turn = 0
  const scan = async (file) => {
    if (!file || person) return
    const mine = ++turn
    $("found").textContent = t("We read your document…")
    try {
      const photo = await createImageBitmap(file), canvas = make("canvas"), size = Math.min(1, 1800 / Math.max(photo.width, photo.height))
      canvas.width = photo.width * size; canvas.height = photo.height * size
      canvas.getContext("2d").drawImage(photo, 0, 0, canvas.width, canvas.height)
      const r = await fetch(S.read_id, { method: "POST", headers: { Accept: "application/json", "Content-Type": "image/jpeg" }, body: await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85)) })
      if (!r.ok) throw new Error()
      const found = await r.json()
      if (mine != turn) return
      person = found
      const name = [person.last_name, person.first_name].filter(Boolean).join(" ")
      if (!typed) form.name.value = name
      $("found").textContent = "✓ " + [name, new Date(person.birthday + "T00:00").toLocaleDateString(S.lang, { dateStyle: "medium" }), t(genders[person.sex] || "")].filter(Boolean).join(", ") + ". " + t("Is it right? If not, change the name.")
    } catch { if (mine == turn) $("found").textContent = t("We cannot read this picture. You can still send it: write your name below.") }
  }
  // keep: empty details of the profile get what is on the card.
  const keep = async (wrote) => {
    const name = person && wrote == [person.last_name, person.first_name].filter(Boolean).join(" ") && !u.first_name && !u.last_name
    const more = person ? { ...(name && { first_name: person.first_name, last_name: person.last_name }), ...(!u.birthday && { birthday: person.birthday }), ...(!u.gender && person.sex && { gender: genders[person.sex] }) } : {}
    if (!Object.keys(more).length) return
    await api("PUT", "/me", more)
    Object.assign(u, more)
    for (const k in more) if (!$("f_" + k).value) $("f_" + k).value = more[k]
  }
  show(await api("GET", "/check", undefined, S.members))
  press($("ask"), async () => {
    const wrote = form.name.value
    show(await api("POST", "/check", new FormData($("ask")), S.members))
    await keep(wrote).catch(() => {}) // the documents are sent already
    // Back to the page that asked for the documents, only of this site.
    const next = back && new URL(back, location.href)
    if (next && next.origin == location.origin) location.href = next.href
  })
  if (location.hash == "#check") $("check").scrollIntoView()
}

const SHOP = { draft: "Not applied yet", waiting: "Waiting", open: "Online", blocked: "Blocked" }

async function checks(page = 1) {
  const list = await api("GET", "/admin?" + new URLSearchParams({ status: $("which").value, q: $("q").value.trim(), page }), undefined, S.members)
  $("next_page").hidden = list.length < 50
  $("more").onclick = () => checks(page + 1).catch((error) => say(error.message))
  $("empty").hidden = list.length > 0
  $("checks").replaceChildren(...list.map((c) => {
    const done = c.status == "passed", box = make("section", null, "panel block"), at = "/admin/" + encodeURIComponent(c.user_id), files = make("div", null, "files"), row = make("form", null, "flat row"), reason = make("input"), no = make("button", t(done ? "Take the badge back" : "Refuse"), "stop"), yes = make("button", t("Accept"), "main primary")
    for (let n = 0; n < c.files; n++) {
      const a = make("a"), image = make("img")
      a.href = image.src = S.members + at + "/" + n; a.target = "_blank"; image.alt = t(shotsOf(c.kind)[n] || "Document")
      image.onerror = () => a.replaceChildren(image.alt) // a PDF
      a.append(image, make("small", image.alt)); files.append(a)
    }
    const who = make("a", t("Look at the page")); who.href = S.page + encodeURIComponent(c.user_id)
    reason.placeholder = reason.ariaLabel = t("Reason, the user reads it"); reason.maxLength = 500; no.type = "button"
    const decide = async (pass) => { await api("PUT", at, { pass, reason: reason.value }, S.members); await checks(page) }
    press(row, () => done ? 0 : decide(true))
    press(no, () => { if (!reason.value.trim()) throw new Error("Write a reason first."); return decide(false) })
    yes.hidden = c.status != "waiting"; no.hidden = c.status == "refused"
    row.append(reason, no, yes)
    const shop = make("p")
    if (c.shop) {
      const open = c.shop_state == "open", name = make(S.shops_url ? "a" : "b", c.shop)
      if (S.shops_url) name.href = S.shops_url + "?q=" + encodeURIComponent(c.user_id)
      shop.append(t("Shop") + ": ", name, " ", make("b", t(SHOP[c.shop_state] || c.shop_state), open ? "good" : "bad"))
      if (S.shops && (open || c.shop_state == "blocked")) {
        const turn = make("button", t(open ? "Block the shop" : "Open the shop"), open ? "stop" : ""); turn.type = "button"
        press(turn, async () => {
          if (open && !reason.value.trim()) throw new Error("Write a reason first.")
          await api("PUT", "/" + encodeURIComponent(c.user_id), { status: open ? "blocked" : "open", reason: open ? reason.value : "" }, S.shops)
          await checks(page)
        })
        row.append(turn)
      }
    }
    box.append(make("h2", c.name), make("p", t(kinds[c.kind] || c.kind) + ", " + new Date(c.created_at).toLocaleString(S.lang, { dateStyle: "medium", timeStyle: "short" }), "muted"), ...(done && !c.files ? [make("p", t("The pictures were deleted after the decision."), "muted")] : []), ...(c.status == "refused" ? [make("p", t("Refused") + ": " + c.reason, "bad")] : []), ...(c.shop ? [shop] : []), ...(S.page ? [who] : []), files, row)
    return box
  }))
}

async function me() {
  let u, read, changed = false, verified = false
  const mark = () => { if (verified && !$("who").querySelector(".ok-badge")) {
    const icon = make("span", null, "ok-badge")
    icon.title = icon.ariaLabel = t("This user is verified"); icon.role = "img"
    icon.append($("check").querySelector(".ok-badge svg").cloneNode(true)); $("f_display_name").after(icon)
  } }
  const card = () => face($("c_photo"), { ...u, ...read(), photo: u.photo })
  const bar = (state) => {
    changed = state == "changed"
    $("bar").hidden = !state
    $("bar").classList.toggle("saved", state == "saved")
    $("saved").textContent = state ? t(changed ? "You have changes" : "Saved") : ""
  }
  const draw = () => {
    $("who").replaceChildren()
    read = form($("fields"), u, "f_")
    // The name is in the first card.
    $("who").append($("f_display_name").parentNode)
    mark()
    $("f_display_name").placeholder = t("Add your name")
    card()
    bar("")
  }
  try { u = await api("GET", "/me") } catch (error) { return say(error.message) }
  if (!u.time_zone) u.time_zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""
  draw()
  $("details").hidden = false
  $("details").oninput = (e) => { if (e.target.name) { card(); if (!changed) { bar("changed"); e.target.scrollIntoView({ block: "nearest" }) } } }
  $("undo").onclick = draw
  addEventListener("beforeunload", (e) => { if (changed) e.preventDefault() })
  if (S.addresses) places(u).catch((error) => say(error.message))
  if (S.members) verify(u, () => { verified = true; mark() }).catch((error) => say(error.message))
  if (S.page) $("page").href = S.page + encodeURIComponent(u.id)
  $("photo_box").hidden = !S.files
  $("remove").hidden = !u.photo
  const photo = async (id) => { u.photo = (await api("PUT", "/me", { photo: id })).photo; $("remove").hidden = !u.photo; card() }
  const take = async (file) => {
    if (!file) return
    $("photo").disabled = true; say("")
    try { await photo(await upload(file, "photo")) } catch (error) { say(error.message) }
    $("photo").disabled = false
  }
  // The person moves and zooms the photo first.
  if (S.files) import(S.files + "/crop.js").then(({ field }) => field($("photo"), {}, () => picture(u.photo), take), () => $("photo").addEventListener("change", () => { const file = $("photo").files[0]; $("photo").value = ""; take(file) }))
  press($("remove"), () => photo(""))
  press($("details"), async () => { const sent = JSON.stringify(read()); u = { ...(await api("PUT", "/me", JSON.parse(sent))), photo: u.photo }; if (JSON.stringify(read()) != sent) return; draw(); bar("saved"); setTimeout(() => { if (!changed) bar("") }, 2500) })
}

function admin() {
  let page = 1, open = null, read
  const name = (u) => u.display_name || [u.first_name, u.last_name].filter(Boolean).join(" ") || t("No name yet")
  const load = async () => {
    const users = await api("GET", "?" + new URLSearchParams({ q: $("q").value, page, limit: 50 }))
    $("rows").replaceChildren(...users.map((u) => {
      const tr = make("tr"), b = make("button", name(u), "link"), photo = make("i", null, "face")
      b.type = "button"
      face(photo, u)
      b.onclick = () => show(u)
      const who = make("div", null, "name")
      who.append(photo, b)
      tr.append(cell("wrap", who), cell("", u.phone || "—"), cell("wrap ph-hide", Object.values(u.fields).filter(Boolean).slice(0, 3).join(", ") || "—"), cell("ph-hide muted", u.id))
      return tr
    }))
    $("empty").hidden = users.length > 0
    $("next_page").hidden = users.length < 50
  }
  const show = (u) => {
    open = u
    $("u_name").textContent = name(u)
    $("u_id").textContent = u.id
    face($("u_face"), u)
    read = form($("u_fields"), u, "u_")
    $("box").querySelector(".error").textContent = ""
    if (!$("box").open) $("box").showModal()
  }
  press($("find"), async () => { page = 1; await load() })
  press($("more"), async () => { page++; await load() })
  press($("save"), async () => { show(await api("PUT", "/" + encodeURIComponent(open.id), read())); $("box").close(); await load() })
  press($("delete"), async () => {
    if (!confirm(t("Delete the details of this user? The account stays."))) return
    await api("DELETE", "/" + encodeURIComponent(open.id))
    $("box").close()
    await load()
  })
  $("close").onclick = () => $("box").close()
  load().catch((error) => say(error.message))
}

// The chosen picture shows at once in its field.
document.addEventListener("change", e => {
  const room = e.target.files && e.target.closest(".drop")?.querySelector(".room"), file = e.target.files?.[0]
  if (room) { room.style.backgroundImage = file ? `url("${URL.createObjectURL(file)}")` : ""; room.classList.toggle("full", !!file) }
}, true)

// Every upload field takes files that are dropped on it; a file next to it does not open and close the page.
const fits = (field, file) => !field.accept || field.accept.split(",").some(a => a.trim().startsWith(".") ? file.name.toLowerCase().endsWith(a.trim()) : new RegExp("^" + a.trim().replace("*", ".*") + "$").test(file.type))
for (const kind of ["dragover", "dragleave", "drop"]) document.addEventListener(kind, e => {
  if (!e.dataTransfer?.types.includes("Files") || !document.querySelector("[type=file]")) return
  e.preventDefault()
  const from = e.target.closest ? e.target : e.target.parentElement
  const place = from?.closest(":is(label,.cover,.face,.pic):has([type=file]:not(:disabled))"), field = place?.querySelector("[type=file]")
  if (!field || field.closest("[hidden]")) return
  place.classList.toggle("over", kind === "dragover")
  const files = kind === "drop" ? [...e.dataTransfer.files].filter(file => fits(field, file)).slice(0, field.multiple ? 99 : 1) : []
  if (!files.length) return
  const all = new DataTransfer()
  for (const file of files) all.items.add(file)
  field.files = all.files
  field.dispatchEvent(new Event("change", { bubbles: true }))
})
