package patch

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"regexp"
	"strings"
	"testing"
	"unicode/utf16"
)

// Runs the "Generating patch from commits" scenarios straight from the feature file.
func TestFeatureFile(t *testing.T) {
	file, err := os.ReadFile("../../features/onion-diff.feature")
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
			var want struct{ Edits []Edit }
			if err := json.Unmarshal([]byte(b[2][1]), &want); err != nil {
				t.Fatal(err)
			}
			got := diff(t, "hello.txt", indent.ReplaceAllString(b[0][1], ""), indent.ReplaceAllString(b[1][1], ""))
			if !reflect.DeepEqual(got.Edits, want.Edits) {
				g, _ := json.Marshal(got.Edits)
				t.Errorf("got %s", g)
			}
		})
	}
}

func TestEditsGiveTheNewText(t *testing.T) {
	cases := map[string][2]string{
		"new file":              {"", "a\nb\n"},
		"deleted file":          {"a\nb\n", ""},
		"line break added last": {"a", "a\n"},
		"line break removed":    {"a\nb\n", "a\nb"},
		"emoji before the edit": {"😀 one 😀 two\n", "😀 one 😀 three\n"},
		"windows line breaks":   {"a\r\nb c\r\n", "a\r\nb d\r\n"},
		"joined lines":          {"a b\nc d\n", "a b c d\n"},
		"empty lines between":   {"a\n\n\nb\n", "x\n\n\ny\n"},
		"looks like a diff":     {"-- a/x\n@@ -1 +1 @@\n", "++ b/x\ndiff --git a/y b/y\n"},
		"far apart":             {"a\n1\n2\n3\n4\n5\n6\nb\n", "x\n1\n2\n3\n4\n5\n6\ny\n"},
		"only spaces":           {"a  b\n", "a b\n"},
	}
	random := rand.New(rand.NewSource(1))
	text := func() string {
		var s strings.Builder
		for range random.Intn(40) {
			s.WriteString([]string{"a", "b", "ccc", "é", "😀", " ", "  ", "\t", "\n", "\n", "\n\n"}[random.Intn(11)])
		}
		return s.String()
	}
	for i := range 400 {
		cases[fmt.Sprint("random ", i)] = [2]string{text(), text()}
	}
	from, to := map[string]string{}, map[string]string{}
	for name, c := range cases {
		if c[0] != c[1] {
			from[name], to[name] = c[0], c[1]
		}
	}
	files := diffAll(t, from, to)
	if len(files) != len(from) {
		t.Fatalf("got %d files, want %d", len(files), len(from))
	}
	for _, f := range files {
		if got := apply(from[f.Name], f.Edits); got != to[f.Name] {
			t.Errorf("%s: from %q got %q, want %q", f.Name, from[f.Name], got, to[f.Name])
		}
	}
}

// Above the table limit, git compares the words.
func TestAHugeRewrittenBlock(t *testing.T) {
	var from, to strings.Builder
	for i := range 4000 {
		fmt.Fprintf(&from, "old %d word\n", i)
		fmt.Fprintf(&to, "new %d words here\n", i)
	}
	if got := apply(from.String(), diff(t, "x", from.String(), to.String()).Edits); got != to.String() {
		t.Error("the text is wrong")
	}
}

func TestFileNames(t *testing.T) {
	from, to := map[string]string{}, map[string]string{}
	for _, name := range []string{"a b.txt", "x b/y.txt", "tab\there", "line\nbreak", `quote".txt`, "é.txt"} {
		from[name], to[name] = "1\n", "2\n"
	}
	for _, f := range diffAll(t, from, to) {
		if _, known := from[f.Name]; !known {
			t.Errorf("got the name %q", f.Name)
		}
		delete(from, f.Name)
	}
	if len(from) > 0 {
		t.Errorf("missing %q", from)
	}
}

// Characters that you can't see, or that change the order of what you see, can make code look different from what runs (F4).
// Each has to reach the page exactly as it is in the file, in an edit at the right place. The page doesn't warn about them yet.
func TestInvisibleCharactersAreKept(t *testing.T) {
	characters := map[string]string{
		"right-to-left override":  "\u202e",
		"left-to-right override":  "\u202d",
		"right-to-left embedding": "\u202b",
		"end of direction change": "\u202c",
		"right-to-left isolate":   "\u2067",
		"left-to-right isolate":   "\u2066",
		"end of isolate":          "\u2069",
		"right-to-left mark":      "\u200f",
		"zero width space":        "\u200b",
		"zero width non-joiner":   "\u200c",
		"zero width joiner":       "\u200d",
		"word joiner":             "\u2060",
		"byte order mark":         "\ufeff",
		"soft hyphen":             "\u00ad",
		"no-break space":          "\u00a0",
		"line separator":          "\u2028",
		"tag letter, two units":   "\U000e0061",
	}
	from, to := map[string]string{}, map[string]string{}
	for name, c := range characters {
		from[name] = "if admin {\n"
		to[name] = "if adm" + c + "in {\n"
	}
	files := diffAll(t, from, to)
	if len(files) != len(characters) {
		t.Fatalf("got %d files, want %d", len(files), len(characters))
	}
	for _, f := range files {
		want := []Edit{{Start: Place{1, 4}, End: &Place{1, 8}, Remove: "admin", Add: "adm" + characters[f.Name] + "in"}}
		if !reflect.DeepEqual(f.Edits, want) {
			t.Errorf("%s: got %+v", f.Name, f.Edits)
		}
	}
	// Taking them out again has to work too, because then the place of the edit counts them.
	for _, f := range diffAll(t, to, from) {
		if got := apply(to[f.Name], f.Edits); got != from[f.Name] {
			t.Errorf("%s, taken out: got %+q", f.Name, got)
		}
	}
}

func TestBinaryFile(t *testing.T) {
	if got := diff(t, "x.png", "a\x00b", "a\x00c"); !got.NoText || len(got.Edits) > 0 {
		t.Errorf("got %+v", got)
	}
}

// diff runs a real git diff between two versions of one file.
func diff(t *testing.T, name, from, to string) File {
	t.Helper()
	files := diffAll(t, map[string]string{name: from}, map[string]string{name: to})
	if len(files) != 1 {
		t.Fatalf("got %d files", len(files))
	}
	return files[0]
}

// diffAll does the same for many files, by name. An empty version means that there is no file.
func diffAll(t *testing.T, from, to map[string]string) []File {
	t.Helper()
	dir := t.TempDir()
	run := func(args ...string) string {
		cmd := exec.Command("git", append([]string{"-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.quotePath=false", "-c", "core.autocrlf=false"}, args...)...)
		out, err := cmd.Output()
		if err != nil {
			t.Fatal(args, err)
		}
		return string(out)
	}
	run("init", "-q")
	for _, version := range []map[string]string{from, to} {
		for name, text := range version {
			path := filepath.Join(dir, name)
			if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
				t.Fatal(err)
			}
			os.Remove(path)
			if text != "" {
				if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
					t.Fatal(err)
				}
			}
		}
		run("add", "-A")
		run("commit", "-qm", "x", "--allow-empty")
	}
	var files []File
	out := run("diff", "-U0", "--inter-hunk-context=3", "--no-renames", "HEAD~", "HEAD")
	if err := Read(strings.NewReader(out), func(f File) error { files = append(files, f); return nil }); err != nil {
		t.Fatal(err)
	}
	return files
}

// apply plays the edits, counting cols like the page does.
func apply(text string, edits []Edit) string {
	units := utf16.Encode([]rune(text))
	offset := func(p Place) int {
		at := 0
		for line := 1; line < p.Line; at++ {
			if units[at] == '\n' {
				line++
			}
		}
		return at + p.Col - 1
	}
	var out []uint16
	old := 0
	for _, e := range edits {
		at := offset(e.Start)
		out = append(append(out, units[old:at]...), utf16.Encode([]rune(e.Add))...)
		old = at
		if e.End != nil {
			old = offset(*e.End) + 1
		}
	}
	return string(utf16.Decode(append(out, units[old:]...)))
}
