const S = JSON.parse(document.getElementById("settings").textContent)
const $ = (id) => document.getElementById(id)
// Numbers stay: Texts {"The file has # pages": "..."} fits every number.
const t = (text) => {
  if (S.texts[text]) return S.texts[text]
  const numbers = text.match(/\d+/g) || [], found = S.texts[text.replace(/\d+/g, "#")]
  return found ? found.replace(/#/g, () => numbers.shift()) : text
}
for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.textContent)
for (const e of document.querySelectorAll("input[aria-label]")) e.ariaLabel = t(e.ariaLabel)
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
  if (r.status == 401) { location.href = S.login; throw new Error("Please sign in.") }
  if (!r.ok) throw Object.assign(new Error(data.error || "Something went wrong, try again."), { status: r.status })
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
  const group = (title, inputs) => { const s = make("section"); s.append(make("h2", t(title)), ...inputs); return s }
  const known = (...names) => names.map((n) => input(n, u[n], label(n))), own = Object.keys(u.fields || {}).sort().map((n) => input("fields." + n, u.fields[n], label(n)))
  box.replaceChildren(group("Name", known("display_name", "first_name", "last_name")), group("Personal", known("phone", "birthday", "gender")), group("More", [...own, ...known("language", "time_zone", "bio")]))
  return () => {
    const out = { fields: {} }
    for (const e of box.closest("form").querySelectorAll("[name]")) if (e.name.startsWith("fields.")) out.fields[e.name.slice(7)] = e.value; else out[e.name] = e.value
    return out
  }
}

if (S.mode == "me") me()
else if (S.mode == "checks") checks().catch((error) => say(error.message))
else admin()

// upload: saves the chosen picture and returns its ID.
async function upload(input, name) {
  const body = new FormData()
  body.append("file", input.files[0])
  input.value = ""
  return (await api("POST", "?public=" + (S.public.includes(name) ? 1 : 0), body, S.files)).id
}

async function places() {
  const form = $("place_form").elements, keys = ["label", "name", "phone", "line", "village", "commune", "district", "province", "country"]
  let open
  const edit = (a) => {
    open = a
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
      if (a.default) box.append(make("i", t("Used first"), "ok"))
      box.onclick = () => edit(a)
      return box
    }))
  }
  $("add").onclick = () => edit({})
  $("place_close").onclick = () => $("place").close()
  press($("place_form"), async () => {
    const body = { postal_code: open.postal_code || "", default: form.default.checked }
    for (const k of keys) body[k] = form[k].value
    await api(open.id ? "PUT" : "POST", open.id ? "/" + open.id : "", body, S.addresses)
    $("place").close()
    await load()
  })
  press($("place_delete"), async () => { if (!confirm(t("Delete this address?"))) return; await api("DELETE", "/" + open.id, undefined, S.addresses); $("place").close(); await load() })
  await load()
}

const kinds = { id_card: "ID card", passport: "Passport", business: "Business license" }

async function verify() {
  const show = (c) => {
    $("check_state").textContent = c.status == "passed" ? "✓ " + t("You are verified. Everybody sees the mark on your page.") : c.status == "waiting" ? t("We look at your documents. You can send new ones.") : c.status == "refused" ? t("We could not accept it:") + " " + c.reason : t("Send a picture of your document and get the mark “Verified” on your page.")
    $("ask").hidden = c.status == "passed"
    $("ask").elements.kind.replaceChildren(...c.kinds.map((k) => new Option(t(kinds[k] || k), k)))
  }
  show(await api("GET", "/check", undefined, S.members))
  press($("ask"), async () => { show(await api("POST", "/check", new FormData($("ask")), S.members)); $("ask").reset() })
  if (location.hash == "#check") $("check").scrollIntoView()
}

async function checks() {
  const list = await api("GET", "/admin?status=waiting", undefined, S.members)
  $("empty").hidden = list.length > 0
  $("checks").replaceChildren(...list.map((c) => {
    const box = make("section", null, "panel block"), at = "/admin/" + encodeURIComponent(c.user_id), files = make("div", null, "files"), row = make("form", null, "flat row"), reason = make("input"), no = make("button", t("Refuse"), "stop"), yes = make("button", t("Accept"), "main primary")
    for (let n = 0; n < c.files; n++) {
      const a = make("a"), image = make("img")
      a.href = image.src = S.members + at + "/" + n; a.target = "_blank"; image.alt = t("Document") + " " + (n + 1)
      image.onerror = () => a.replaceChildren(image.alt) // a PDF
      a.append(image); files.append(a)
    }
    const who = make("a", t("Look at the page")); who.href = S.page + encodeURIComponent(c.user_id)
    reason.placeholder = reason.ariaLabel = t("Reason, the user reads it"); reason.maxLength = 500; no.type = "button"
    const decide = async (pass) => { await api("PUT", at, { pass, reason: reason.value }, S.members); await checks() }
    press(row, () => decide(true))
    press(no, () => { if (!reason.value.trim()) throw new Error("Write a reason first."); return decide(false) })
    row.append(reason, no, yes)
    box.append(make("h2", c.name), make("p", t(kinds[c.kind] || c.kind) + ", " + new Date(c.created_at).toLocaleString(S.lang, { dateStyle: "medium", timeStyle: "short" }), "muted"), ...(S.page ? [who] : []), files, row)
    return box
  }))
}

async function me() {
  let u, read, changed = false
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
    // The name and the text about me are in the first card.
    $("who").append($("f_display_name").parentNode, $("f_bio").parentNode)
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
  if (S.addresses) places().catch((error) => say(error.message))
  if (S.members) verify().catch((error) => say(error.message))
  if (S.page) $("page").href = S.page + encodeURIComponent(u.id)
  $("photo_box").hidden = $("cover_box").hidden = !S.files
  const cover = async (id) => { u.cover = (await api("PUT", "/me", { cover: id })).cover; wide() }
  const wide = () => { $("no_cover").hidden = !u.cover; $("cover_box").style.backgroundImage = u.cover ? `url("${picture(u.cover)}")` : "" }
  wide()
  press($("cover"), async () => { if ($("cover").files[0]) await cover(await upload($("cover"), "cover")) })
  press($("no_cover"), () => cover(""))
  $("remove").hidden = !u.photo
  const photo = async (id) => { u.photo = (await api("PUT", "/me", { photo: id })).photo; $("remove").hidden = !u.photo; card() }
  press($("photo"), async () => {
    if ($("photo").files[0]) await photo(await upload($("photo"), "photo"))
  })
  press($("remove"), () => photo(""))
  press($("details"), async () => { const sent = JSON.stringify(read()); u = { ...(await api("PUT", "/me", JSON.parse(sent))), photo: u.photo, cover: u.cover }; if (JSON.stringify(read()) != sent) return; draw(); bar("saved"); setTimeout(() => { if (!changed) bar("") }, 2500) })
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
