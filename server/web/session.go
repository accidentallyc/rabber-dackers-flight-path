package web

import (
	"encoding/json"
	"net/http"

	"flightpath/session"
)

// showSession gives what was saved of a review session. Only the page knows what the items mean.
func showSession(w http.ResponseWriter, r *http.Request, sessions session.Store) {
	items, err := sessions.Items(r.URL.Query().Get("branch"))
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(items)
}

// saveSession saves one item of a review session, or forgets it when the item is null.
func saveSession(w http.ResponseWriter, r *http.Request, sessions session.Store) {
	var change struct {
		Branch string          `json:"branch"` // a ref
		ID     string          `json:"id"`
		Item   json.RawMessage `json:"item"`
	}
	if err := json.NewDecoder(r.Body).Decode(&change); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if change.Branch == "" || change.ID == "" || change.Item == nil {
		http.Error(w, "this is not an item of a review session", http.StatusBadRequest)
		return
	}
	var err error
	if string(change.Item) == "null" {
		err = sessions.Remove(change.Branch, change.ID)
	} else {
		err = sessions.Put(change.Branch, change.ID, change.Item)
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
