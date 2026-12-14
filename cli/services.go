package main

import (
	"net/url"
	"strconv"
)

type Bookmark struct {
	ID       string  `json:"id"`
	Title    string  `json:"title"`
	URL      string  `json:"url"`
	Category *string `json:"category"`
	Source   string  `json:"source"`
}

type Bookmarks struct {
	Bookmarks []Bookmark `json:"bookmarks"`
	SyncedAt  *string    `json:"syncedAt"`
}

type Address struct {
	Name    string `json:"name"`
	Address string `json:"address"`
}

func (a Address) Label() string {
	if a.Name != "" {
		return a.Name
	}
	return a.Address
}

type Folder struct {
	Path   string  `json:"path"`
	Name   string  `json:"name"`
	Role   *string `json:"role"`
	Total  int     `json:"total"`
	Unread int     `json:"unread"`
}

type MailSummary struct {
	UID            int       `json:"uid"`
	From           Address   `json:"from"`
	To             []Address `json:"to"`
	Subject        string    `json:"subject"`
	Date           string    `json:"date"`
	Seen           bool      `json:"seen"`
	Answered       bool      `json:"answered"`
	HasAttachments bool      `json:"hasAttachments"`
	Preview        string    `json:"preview"`
}

type Mailbox struct {
	Address string   `json:"address"`
	Folders []Folder `json:"folders"`
	Listing struct {
		Folder    Folder        `json:"folder"`
		Messages  []MailSummary `json:"messages"`
		Query     string        `json:"query"`
		Truncated bool          `json:"truncated"`
	} `json:"listing"`
}

type MailMessage struct {
	MailSummary
	Cc          []Address `json:"cc"`
	Text        string    `json:"text"`
	Attachments []struct {
		Filename string  `json:"filename"`
		Size     float64 `json:"size"`
	} `json:"attachments"`
}

type Finding struct {
	Tone    string `json:"tone"`
	Text    string `json:"text"`
	Section string `json:"section"`
	Service string `json:"service"`
}

type Disk struct {
	Label string  `json:"label"`
	Path  string  `json:"path"`
	Total float64 `json:"total"`
	Free  float64 `json:"free"`
}

type Host struct {
	Hostname string    `json:"hostname"`
	Kernel   string    `json:"kernel"`
	CPUModel *string   `json:"cpuModel"`
	Cores    int       `json:"cores"`
	Load     []float64 `json:"load"`
	CPU      *float64  `json:"cpu"`
	Memory   struct {
		Total     float64 `json:"total"`
		Available float64 `json:"available"`
	} `json:"memory"`
	Swap *struct {
		Total float64 `json:"total"`
		Free  float64 `json:"free"`
	} `json:"swap"`
	Uptime    float64 `json:"uptime"`
	Disks     []Disk  `json:"disks"`
	CheckedAt int64   `json:"checkedAt"`
	Local     *struct {
		Kind string `json:"kind"`
	} `json:"local"`
}

type Docker struct {
	OK       bool   `json:"ok"`
	Error    string `json:"error"`
	Running  int    `json:"running"`
	Problems []struct {
		Name   string `json:"name"`
		State  string `json:"state"`
		Status string `json:"status"`
	} `json:"problems"`
	Images *struct {
		Size        float64 `json:"size"`
		Reclaimable float64 `json:"reclaimable"`
		Count       int     `json:"count"`
	} `json:"images"`
	BuildCache *struct {
		Size        float64 `json:"size"`
		Reclaimable float64 `json:"reclaimable"`
	} `json:"buildCache"`
}

type Hetzner struct {
	OK     bool   `json:"ok"`
	Error  string `json:"error"`
	Name   string `json:"name"`
	Status string `json:"status"`
	Type   *struct {
		Name   string  `json:"name"`
		Cores  int     `json:"cores"`
		Memory float64 `json:"memory"`
		Disk   float64 `json:"disk"`
	} `json:"type"`
	Location *string `json:"location"`
	IPv4     *string `json:"ipv4"`
	Traffic  *struct {
		Included float64 `json:"included"`
		Outgoing float64 `json:"outgoing"`
		Incoming float64 `json:"incoming"`
	} `json:"traffic"`
	Backups     bool `json:"backups"`
	LatestImage *struct {
		Kind    string `json:"kind"`
		Created string `json:"created"`
	} `json:"latestImage"`
	Monthly *float64 `json:"monthly"`
	Cost    *struct {
		Plan    float64  `json:"plan"`
		Backups float64  `json:"backups"`
		IPv4    float64  `json:"ipv4"`
		PerTb   *float64 `json:"perTb"`
	} `json:"cost"`
}

type Server struct {
	Host    Host     `json:"host"`
	Docker  *Docker  `json:"docker"`
	Hetzner *Hetzner `json:"hetzner"`
	Backups struct {
		Dir    string `json:"dir"`
		Count  int    `json:"count"`
		Latest *struct {
			Name string  `json:"name"`
			At   string  `json:"at"`
			Size float64 `json:"size"`
		} `json:"latest"`
	} `json:"backups"`
	Findings []Finding `json:"findings"`
}

type SiteIssue struct {
	Text  string   `json:"text"`
	Hosts []string `json:"hosts"`
	Tone  string   `json:"tone"`
}

type Site struct {
	Name     string      `json:"name"`
	Status   string      `json:"status"`
	State    string      `json:"state"`
	Label    string      `json:"label"`
	URL      *string     `json:"url"`
	Dokploy  *string     `json:"dokploy"`
	Issues   []SiteIssue `json:"issues"`
	Services []struct {
		Name       string  `json:"name"`
		Type       string  `json:"type"`
		Status     string  `json:"status"`
		Image      *string `json:"image"`
		Source     *string `json:"source"`
		LastDeploy *struct {
			Status string  `json:"status"`
			At     *string `json:"at"`
			Title  string  `json:"title"`
		} `json:"lastDeploy"`
	} `json:"services"`
	Domains []struct {
		Host     string  `json:"host"`
		URL      string  `json:"url"`
		Status   *int    `json:"status"`
		Ms       *int    `json:"ms"`
		Error    *string `json:"error"`
		CertDays *int    `json:"certDays"`
	} `json:"domains"`
}

type Sites struct {
	Configured bool    `json:"configured"`
	Error      *string `json:"error"`
	CheckedAt  string  `json:"checkedAt"`
	Sites      []Site  `json:"sites"`
}

type Read[T any] struct {
	OK    bool   `json:"ok"`
	Error string `json:"error"`
	Data  T      `json:"data"`
}

type Money struct {
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
}

type Spend struct {
	Name   string  `json:"name"`
	Model  string  `json:"model"`
	Day    string  `json:"day"`
	Amount float64 `json:"amount"`
}

type Usage struct {
	CheckedAt string `json:"checkedAt"`
	Claude    *Read[struct {
		Month    float64  `json:"month"`
		Forecast float64  `json:"forecast"`
		Budget   *float64 `json:"budget"`
		Days     []Spend  `json:"days"`
		Keys     []Spend  `json:"keys"`
		Models   []Spend  `json:"models"`
	}] `json:"claude"`
	Voice *Read[struct {
		Used     float64 `json:"used"`
		Limit    float64 `json:"limit"`
		ResetsAt *string `json:"resetsAt"`
		Tier     *string `json:"tier"`
		Overage  float64 `json:"overage"`
		Currency string  `json:"currency"`
	}] `json:"voice"`
	Speech *Read[struct {
		Balances []struct {
			Project string  `json:"project"`
			Amount  float64 `json:"amount"`
			Units   string  `json:"units"`
		} `json:"balances"`
		Low float64 `json:"low"`
	}] `json:"speech"`
	Mail *Read[struct {
		Plans []struct {
			Type    string  `json:"type"`
			Credits float64 `json:"credits"`
			Kind    *string `json:"kind"`
			EndsAt  *string `json:"endsAt"`
		} `json:"plans"`
	}] `json:"mail"`
	Revenue *Read[struct {
		Test      bool    `json:"test"`
		Available []Money `json:"available"`
		Pending   []Money `json:"pending"`
		Active    int     `json:"active"`
		Monthly   []Money `json:"monthly"`
		PastDue   int     `json:"pastDue"`
		Started   int     `json:"started"`
		Canceled  int     `json:"canceled"`
		Month     struct {
			Net      []Money `json:"net"`
			Payments int     `json:"payments"`
		} `json:"month"`
		LastMonth []Money `json:"lastMonth"`
	}] `json:"revenue"`
	Storage *Read[[]struct {
		Name     string   `json:"name"`
		Type     string   `json:"type"`
		Used     float64  `json:"used"`
		Size     float64  `json:"size"`
		Monthly  *float64 `json:"monthly"`
		Location *string  `json:"location"`
	}] `json:"storage"`
	Bucket *Read[struct {
		Bucket   string  `json:"bucket"`
		Bytes    float64 `json:"bytes"`
		Objects  int     `json:"objects"`
		Included float64 `json:"included"`
	}] `json:"bucket"`
	Hetzner       *Hetzner  `json:"hetzner"`
	BucketMonthly *float64  `json:"bucketMonthly"`
	Findings      []Finding `json:"findings"`
	Dashboards    []struct {
		Name     string `json:"name"`
		What     string `json:"what"`
		Projects string `json:"projects"`
		URL      string `json:"url"`
	} `json:"dashboards"`
}

func (c *Client) Bookmarks() (Bookmarks, error) {
	var out Bookmarks
	return out, c.do("GET", "/bookmarks", nil, &out)
}

func (c *Client) Mailbox(folder, query string) (Mailbox, error) {
	var out Mailbox
	q := url.Values{"folder": {folder}}
	if query != "" {
		q.Set("q", query)
	}
	return out, c.do("GET", "/mail?"+q.Encode(), nil, &out)
}

func (c *Client) Message(folder string, uid int) (MailMessage, error) {
	var out struct {
		Message MailMessage `json:"message"`
	}
	q := url.Values{"folder": {folder}, "uid": {strconv.Itoa(uid)}}
	return out.Message, c.do("GET", "/mail/message?"+q.Encode(), nil, &out)
}

func (c *Client) Sites() (Sites, error) {
	var out Sites
	return out, c.do("GET", "/sites", nil, &out)
}

func (c *Client) Server() (Server, error) {
	var out Server
	return out, c.do("GET", "/server", nil, &out)
}

func (c *Client) Usage() (Usage, error) {
	var out Usage
	return out, c.do("GET", "/usage", nil, &out)
}

func (c *Client) SaveNote(id, text string) (Note, error) {
	var out struct {
		Note Note `json:"note"`
	}
	return out.Note, c.do("PATCH", "/notes/"+id, map[string]string{"text": text}, &out)
}

func (c *Client) RenameTask(id, text string) (Task, error) {
	var out struct {
		Task Task `json:"task"`
	}
	return out.Task, c.do("PATCH", "/tasks/"+id, map[string]string{"text": text}, &out)
}
