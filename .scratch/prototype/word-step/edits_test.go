package main

import (
	"encoding/json"
	"os"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

// Runs the "Generating patch from commits" scenarios straight from the feature file.
func TestFeatureFile(t *testing.T) {
	file, err := os.ReadFile("../../../features/onion-diff.feature")
	if err != nil {
		t.Fatal(err)
	}
	rule, _, _ := strings.Cut(string(file), "Rule: An onion diff can span")
	block := regexp.MustCompile(`(?s)"""\n(.*?)\n\s*"""`)
	indent := regexp.MustCompile(`(?m)^ {12}`)
	scenarios := strings.Split(rule, "Scenario:")[1:]
	if len(scenarios) < 7 {
		t.Fatalf("found only %d scenarios", len(scenarios))
	}
	for _, s := range scenarios {
		title, _, _ := strings.Cut(s, "\n")
		t.Run(strings.TrimSpace(title), func(t *testing.T) {
			b := block.FindAllStringSubmatch(s, -1)
			var want Patch
			if err := json.Unmarshal([]byte(b[2][1]), &want); err != nil {
				t.Fatal(err)
			}
			got := editsOf(indent.ReplaceAllString(b[0][1], ""), indent.ReplaceAllString(b[1][1], ""), 1)
			if !reflect.DeepEqual(got, want.Edits) {
				g, _ := json.Marshal(got)
				t.Errorf("got %s", g)
			}
		})
	}
}
