package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

type Task struct {
	ID       string  `json:"id"`
	Text     string  `json:"text"`
	Day      *string `json:"day"`
	Time     *string `json:"time"`
	Repeat   *string `json:"repeat"`
	Priority int     `json:"priority"`
	Project  *string `json:"project"`
	Done     bool    `json:"done"`
	Group    string  `json:"group"`
	When     *string `json:"when"`
}

type Note struct {
	ID        string  `json:"id"`
	Title     string  `json:"title"`
	Body      string  `json:"body"`
	Color     *string `json:"color"`
	UpdatedAt string  `json:"updatedAt"`
}

type Running struct {
	Start          time.Time `json:"start"`
	End            time.Time `json:"end"`
	PlannedMinutes int       `json:"plannedMinutes"`
}

type Focus struct {
	Running       *Running   `json:"running"`
	TodayMinutes  int        `json:"todayMinutes"`
	SessionsToday int        `json:"sessionsToday"`
	GoalMinutes   *int       `json:"goalMinutes"`
	Streak        int        `json:"streak"`
	Pending       *string    `json:"pending"`
	MacSeen       *time.Time `json:"macSeen"`
	Lengths       []int      `json:"lengths"`
}

type Weather struct {
	Temperature float64 `json:"temperature"`
	Condition   string  `json:"condition"`
	High        float64 `json:"high"`
	Low         float64 `json:"low"`
	RainChance  float64 `json:"rainChance"`
	Sunset      string  `json:"sunset"`
}

type Today struct {
	Date    string   `json:"date"`
	Summary string   `json:"summary"`
	Tasks   []Task   `json:"tasks"`
	Focus   Focus    `json:"focus"`
	Weather *Weather `json:"weather"`
}

type Client struct {
	cfg  Config
	http *http.Client
}

func newClient() (*Client, error) {
	cfg, err := loadConfig()
	if err != nil {
		return nil, err
	}
	return &Client{cfg: cfg, http: httpClient()}, nil
}

func httpClient() *http.Client {
	return &http.Client{Timeout: 15 * time.Second}
}

func (c *Client) do(method, path string, body any, out any) error {
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(data)
	}
	req, err := http.NewRequest(method, c.cfg.URL+"/api/v1"+path, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.cfg.Token)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("can't reach %s: %w", c.cfg.URL, err)
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		var problem struct {
			Error string `json:"error"`
		}
		if json.Unmarshal(data, &problem) == nil && problem.Error != "" {
			if res.StatusCode == http.StatusUnauthorized {
				return fmt.Errorf("%s: check the token with `i login`", problem.Error)
			}
			return fmt.Errorf("%s", problem.Error)
		}
		return fmt.Errorf("server answered %s", res.Status)
	}
	if raw, ok := out.(*json.RawMessage); ok {
		*raw = data
		return nil
	}
	if out != nil {
		return json.Unmarshal(data, out)
	}
	return nil
}

func (c *Client) Tasks() ([]Task, error) {
	var out struct {
		Tasks []Task `json:"tasks"`
	}
	return out.Tasks, c.do("GET", "/tasks", nil, &out)
}

func (c *Client) AddTask(text string) (Task, error) {
	var out struct {
		Task Task `json:"task"`
	}
	return out.Task, c.do("POST", "/tasks", map[string]string{"text": text}, &out)
}

func (c *Client) SetDone(id string, done bool) (Task, error) {
	var out struct {
		Task Task `json:"task"`
	}
	return out.Task, c.do("PATCH", "/tasks/"+id, map[string]bool{"done": done}, &out)
}

func (c *Client) DeleteTask(id string) error {
	return c.do("DELETE", "/tasks/"+id, nil, nil)
}

func (c *Client) Notes() ([]Note, error) {
	var out struct {
		Notes []Note `json:"notes"`
	}
	return out.Notes, c.do("GET", "/notes", nil, &out)
}

func (c *Client) AddNote(text string) (Note, error) {
	var out struct {
		Note Note `json:"note"`
	}
	return out.Note, c.do("POST", "/notes", map[string]string{"text": text}, &out)
}

func (c *Client) DeleteNote(id string) error {
	return c.do("DELETE", "/notes/"+id, nil, nil)
}

func (c *Client) Focus() (Focus, error) {
	var out Focus
	return out, c.do("GET", "/focus", nil, &out)
}

func (c *Client) StartFocus(minutes int) (Focus, error) {
	var out Focus
	return out, c.do("POST", "/focus", map[string]int{"minutes": minutes}, &out)
}

func (c *Client) StopFocus() (Focus, error) {
	var out Focus
	return out, c.do("DELETE", "/focus", nil, &out)
}

func (c *Client) Today() (Today, error) {
	var out Today
	return out, c.do("GET", "/today", nil, &out)
}

func (c *Client) Raw(path string) (json.RawMessage, error) {
	var out json.RawMessage
	return out, c.do("GET", path, nil, &out)
}
