# user-ui: Pages for user-api

Two pages for `user-api`. Users see their details on cards, click a value to change it and press "Save changes". Admins search users and change their details.

![Details of a user](screenshot.png)

## Configuration

```go
userapi.Config{UI: userui.New(userui.Config{Prefix: "/profile", Files: "/api/files"})}
```

### Config

| Field | Type | Default |
| --- | --- | --- |
| `Prefix` | `string` | `"/profile"` |
| `Title` | `string` | `"My details"` |
| `Theme` | `string` | `"auto"`, `"light"`, `"dark"` |
| `Scale` | `float64` | `1` |
| `CSS` | `string` | none |
| `Lang` | `string` | `"en"` |
| `Texts` | `map[string]string` | English |
| `Files` | `string` | none = no photo; `"/api/files"`: address of `file-api` |

## Custom

```go
userui.Config{
	CSS: ":root{--pen:#7a1f3d}",
	Texts: map[string]string{"First name": "នាមខ្លួន", "company": "ក្រុមហ៊ុន"}, // your own fields: by their name
}
```

## Theme

Colors, font, gap, corners, borders and shadows come from [theme-ui](https://github.com/SORNISITH/theme-ui). Without it: the default look, light or dark.

```go
themeui.New(themeui.Config{Router: router, Theme: themeui.Nord}).Init() // all UI modules
userui.Config{CSS: themeui.Dracula.CSS()}   // only this one
```

## API

- `userui.New(config Config) *Module`
- `(m *Module) Mount(router gin.IRouter, api, login string, public []string) error`: called by `user-api`

## Endpoints

| Method | Path | Returns |
| --- | --- | --- |
| `GET` | `/profile` | details of the signed-in user |
| `GET` | `/profile/admin` | all users, needs `userapi.Config{Admin}` |
| `GET` | `/profile/web/user.css` `/profile/web/user.js` | style and script |

## Limits

- A photo is a public file of `file-api` when `photo` is in `userapi.Config{Public}`: everybody with the link sees it.
