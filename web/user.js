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
const make = (tag, text, name) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (name) e.className = name; return e }
const say = (message) => { const e = document.querySelector("dialog[open] .error") || $("error"); e.textContent = message ? t(message) : ""; if (message) e.scrollIntoView({ block: "center" }) }

async function api(method, path, body) {
  const form = body instanceof FormData
  let r
  try {
    r = await fetch(S.api + path, { method, headers: form ? { Accept: "application/json" } : { "Content-Type": "application/json", Accept: "application/json" }, body: form ? body : body && JSON.stringify(body) })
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

const FIELDS = { first_name: "First name", last_name: "Last name", display_name: "Display name", phone: "Phone", birthday: "Birthday", gender: "Gender", photo: "Photo", bio: "About me", language: "Language", time_zone: "Time zone" }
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
else admin()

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
  $("photo_box").hidden = !S.files
  $("remove").hidden = !u.photo
  const photo = async (id) => { u.photo = (await api("PUT", "/me", { photo: id })).photo; $("remove").hidden = !u.photo; card() }
  press($("photo"), async () => {
    const file = $("photo").files[0]
    if (!file) return
    const body = new FormData()
    body.append("file", file)
    const r = await fetch(S.files + "?public=" + (S.public.includes("photo") ? 1 : 0), { method: "POST", headers: { Accept: "application/json" }, body }).catch(() => { throw new Error("No connection, try again.") })
    const data = await r.json().catch(() => ({}))
    $("photo").value = ""
    if (!r.ok) throw new Error(data.error || "Something went wrong, try again.")
    await photo(data.id)
  })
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
