// Package userui:
//
//	userapi.Config{UI: userui.New(userui.Config{Prefix: "/profile", Files: "/api/files"})}
//
// Routes: GET /profile  GET /profile/admin  GET /profile/checks
// Custom: Config{CSS: ":root{--pen:#7a1f3d}", Texts: map[string]string{"First name": "នាមខ្លួន", "company": "ក្រុមហ៊ុន"}}
package userui

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"maps"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

//go:embed web
var web embed.FS

var pageTemplate = template.Must(template.ParseFS(web, "web/page.html"))

// Config [Public]: settings of the pages.
type Config struct {
	Prefix     string            // "/profile" (default)
	Title      string            // "My details" (default)
	Theme      string            // "auto" (default) | "light" | "dark"
	Scale      float64           // 1 (default), 1.25 is bigger
	CSS        string            // ":root{--primary:#a30}"
	Lang       string            // "en" (default) | "km" | "vi" | "zh"
	Files      string            // "/api/files", address of file-api to upload a photo and a cover; "" -> no pictures
	Header     template.HTML     // storefrontui.Header(config), your own bar on top
	Addresses  string            // "/api/addresses", address-api: one or more saved addresses; "" -> none
	Provinces  []string          // sellerui.Cambodia, for the addresses; nil -> a text field
	MapURL     string            // "/map/pin.js" of map-ui: button "Pin location" in the addresses
	Shops      string            // "/api/sellers/admin", seller-api: the staff opens and blocks the shop of a person on /profile/checks; "" -> none
	ShopsURL   string            // "/sell/admin", link to that shop
	Members    string            // "/api/members", member-api: the user sends an ID document, the staff looks at it on /profile/checks; "" -> none
	ReadID     string            // "/api/id", your route with idcardapi.Read: POST a picture, gives {"first_name", "last_name", "birthday", "sex"}; "" -> the user writes the name
	PublicURL  string            // "/u/", the user ID is added: link to the public page
	AccountURL string            // "/account", link to password and sign-in
	Texts      map[string]string // {"Search": "ស្វែងរក"}, English text -> your text
}

// Module [Public]: pages for the user and the admin.
type Module struct{ config Config }

// New [Public]: creates the pages.
func New(config Config) *Module {
	or := func(value *string, fallback string) {
		if *value == "" {
			*value = fallback
		}
	}
	or(&config.Prefix, "/profile")
	or(&config.Title, "My details")
	or(&config.Theme, "auto")
	or(&config.Lang, "en")
	if config.Scale == 0 {
		config.Scale = 1
	}
	return &Module{config}
}

// Mount [Public]: mounts the pages; api is the address of user-api, login the sign-in page, public what other users see.
func (m *Module) Mount(router gin.IRouter, api, login string, public []string) error {
	c := m.config
	if c.Theme != "auto" && c.Theme != "light" && c.Theme != "dark" {
		return fmt.Errorf("user-ui: unknown Theme %q", c.Theme)
	}
	if !(c.Scale >= 0.5 && c.Scale <= 3) {
		return errors.New("user-ui: Scale must be 0.5 to 3")
	}
	texts := map[string]string{}
	if source, err := web.ReadFile("web/" + c.Lang + ".json"); err == nil {
		if err := json.Unmarshal(source, &texts); err != nil {
			return fmt.Errorf("user-ui: %w", err)
		}
	}
	maps.Copy(texts, c.Texts)
	base := ""
	if group, ok := router.(interface{ BasePath() string }); ok {
		base = strings.TrimRight(group.BasePath(), "/")
	}
	for path, mode := range map[string]string{"": "me", "/admin": "admin", "/checks": "checks"} {
		if mode == "checks" && c.Members == "" {
			continue
		}
		var page bytes.Buffer
		if err := pageTemplate.Execute(&page, map[string]any{
			"Config": c, "CSS": template.CSS(c.CSS), "Mode": mode, "Base": base + c.Prefix,
			"Settings": map[string]any{"mode": mode, "api": base + api, "base": base + c.Prefix, "login": login, "lang": c.Lang, "texts": texts, "public": public, "files": c.Files, "addresses": c.Addresses, "map_url": c.MapURL, "members": c.Members, "shops": c.Shops, "shops_url": c.ShopsURL, "read_id": c.ReadID, "page": c.PublicURL},
		}); err != nil {
			return fmt.Errorf("user-ui: %w", err)
		}
		router.GET(c.Prefix+path, func(g *gin.Context) { g.Data(http.StatusOK, "text/html; charset=utf-8", page.Bytes()) })
	}
	for name, kind := range map[string]string{"user.css": "text/css; charset=utf-8", "user.js": "text/javascript; charset=utf-8"} {
		data, err := web.ReadFile("web/" + name)
		if err != nil {
			return fmt.Errorf("user-ui: %w", err)
		}
		router.GET(c.Prefix+"/web/"+name, func(g *gin.Context) {
			g.Header("Cache-Control", "no-cache")
			g.Header("X-Content-Type-Options", "nosniff")
			g.Data(http.StatusOK, kind, data)
		})
	}
	return nil
}
