package patch

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"syscall"
)

// Very large changes are compared through files, in a folder like flight-path-<process id>-<random> in the system's temp
// folder. The process id tells a leftover from a folder that another running server still uses.
func makeTemp() (string, error) {
	return os.MkdirTemp("", fmt.Sprintf("flight-path-%d-", os.Getpid()))
}

var tempName = regexp.MustCompile(`^flight-path-(\d+)-\d+$`)

// RemoveLeftovers deletes the temp folders of servers that were stopped in the middle of a comparison.
// What can't be deleted stays, because a review works without it.
func RemoveLeftovers() {
	folders, _ := os.ReadDir(os.TempDir())
	for _, f := range folders {
		m := tempName.FindStringSubmatch(f.Name())
		if m == nil || !f.IsDir() {
			continue
		}
		if id, err := strconv.Atoi(m[1]); err == nil && !isRunning(id) {
			os.RemoveAll(filepath.Join(os.TempDir(), f.Name()))
		}
	}
}

// isRunning says yes when in doubt, because deleting a folder that is in use is worse than keeping a leftover.
func isRunning(id int) bool {
	process, err := os.FindProcess(id)
	if err != nil { // Windows: there is no such process
		return false
	}
	defer process.Release()
	// Signal 0 does nothing on macOS and Linux, and only fails this way when the process is gone.
	return !errors.Is(process.Signal(syscall.Signal(0)), os.ErrProcessDone)
}
