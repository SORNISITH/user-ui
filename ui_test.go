package userui

import (
	"encoding/json"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestPages(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	if err := New(Config{Title: "<b>Sok", Header: "<i>My bar</i>", Addresses: "/api/addresses", Members: "/api/members", Texts: map[string]string{"Search": "</script>"}}).Mount(r.Group("/x"), "/api/users", "/login", []string{"bio"}); err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]string{"/x/profile": `id="place_form"`, "/x/profile/checks": "<i>My bar</i>", "/x/profile/admin": `id="rows"`, "/x/profile/web/user.js": "fetch(", "/x/profile/web/user.css": ":root"} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if body := w.Body.String(); w.Code != 200 || !strings.Contains(body, want) || strings.Contains(body, "<b>Sok") || strings.Contains(body, `"</script>`) {
			t.Error(path, w.Code, body[:min(len(body), 300)])
		}
	}
	for _, wrong := range []Config{{Theme: "pink"}, {Scale: 9}} {
		if New(wrong).Mount(gin.New(), "/api/users", "/login", []string{"bio"}) == nil {
			t.Error("accepted: ", wrong)
		}
	}
}

func TestTexts(t *testing.T) {
	km, source := map[string]string{}, map[string]string{}
	for _, name := range []string{"km.json", "page.html", "user.js"} {
		data, err := web.ReadFile("web/" + name)
		if err != nil {
			t.Fatal(err)
		}
		source[name] = string(data)
	}
	if err := json.Unmarshal([]byte(source["km.json"]), &km); err != nil {
		t.Fatal(err)
	}
	found := regexp.MustCompile(`data-t(?: hidden)?>([^<{]+)<`).FindAllStringSubmatch(source["page.html"], -1)
	for _, text := range append(found, regexp.MustCompile(`\bt\("([^"]+)"\)`).FindAllStringSubmatch(source["user.js"], -1)...) {
		if km[text[1]] == "" && text[1] != "Delete the details of this user? The account stays." {
			t.Error("not in km.json: ", text[1])
		}
	}
}

func TestLanguages(t *testing.T) {
	texts := map[string]map[string]string{}
	for _, lang := range []string{"km", "vi", "zh"} {
		source, err := web.ReadFile("web/" + lang + ".json")
		if err != nil {
			t.Fatal(err)
		}
		var all map[string]string
		if err := json.Unmarshal(source, &all); err != nil {
			t.Fatal(err)
		}
		texts[lang] = all
	}
	for key := range texts["km"] {
		if texts["vi"][key] == "" || texts["zh"][key] == "" {
			t.Errorf("%q is not in every language", key)
		}
	}
}
