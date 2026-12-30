// Demo of user-ui: go run ./example, then open http://127.0.0.1:8090
package main

import (
	_ "embed"
	"html/template"
	"log"
	"net/http"
	"sync"

	themeui "github.com/SORNISITH/theme-ui"
	userui "github.com/SORNISITH/user-ui"
	"github.com/gin-gonic/gin"
)

//go:embed index.html
var pageText string

var page = template.Must(template.New("page").Parse(pageText))

// check [Private]: stops the demo on a setup error.
func check(err error) {
	if err != nil {
		log.Fatal(err)
	}
}

func main() {
	var mu sync.Mutex
	user := gin.H{
		"id": "demo", "first_name": "Dara", "last_name": "Sok", "display_name": "Dara Sok",
		"phone": "012 345 678", "birthday": "1995-05-10", "gender": "male", "bio": "Tea maker",
		"language": "en", "time_zone": "Asia/Phnom_Penh", "fields": map[string]string{},
	}

	r := gin.New()
	check(themeui.New(themeui.Config{Router: r, Pick: func(c *gin.Context) themeui.Theme {
		name, _ := c.Cookie("theme")
		theme, _ := themeui.Find(name)
		return theme
	}}).Init())
	r.GET("/", func(c *gin.Context) {
		if name, set := c.GetQuery("theme"); set {
			if theme, ok := themeui.Find(name); ok {
				c.SetCookie("theme", theme.Name, 0, "/", "", false, true)
			} else {
				c.SetCookie("theme", "", -1, "/", "", false, true)
			}
			c.Redirect(http.StatusSeeOther, "/")
			return
		}
		name, _ := c.Cookie("theme")
		theme, _ := themeui.Find(name)
		c.Header("Content-Type", "text/html; charset=utf-8")
		if err := page.Execute(c.Writer, gin.H{"Themes": themeui.Themes, "Theme": theme}); err != nil {
			log.Print(err)
		}
	})

	api := r.Group("/api/users")
	api.GET("/me", func(c *gin.Context) {
		mu.Lock()
		defer mu.Unlock()
		c.JSON(http.StatusOK, user)
	})
	api.PUT("/me", func(c *gin.Context) {
		var in map[string]any
		if err := c.ShouldBindJSON(&in); err != nil {
			c.Status(http.StatusBadRequest)
			return
		}
		mu.Lock()
		defer mu.Unlock()
		for k, v := range in {
			user[k] = v
		}
		c.JSON(http.StatusOK, user)
	})
	api.GET("", func(c *gin.Context) {
		mu.Lock()
		defer mu.Unlock()
		c.JSON(http.StatusOK, []gin.H{user})
	})
	api.PUT("/:id", func(c *gin.Context) {
		var in map[string]any
		if err := c.ShouldBindJSON(&in); err != nil {
			c.Status(http.StatusBadRequest)
			return
		}
		mu.Lock()
		defer mu.Unlock()
		for k, v := range in {
			user[k] = v
		}
		c.JSON(http.StatusOK, user)
	})

	check(userui.New(userui.Config{Prefix: "/profile"}).Mount(r, "/api/users", "/login", []string{"display_name", "bio"}))
	check(r.Run("127.0.0.1:8090"))
}
