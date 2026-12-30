Feature: Onion Diff
    # A patch is "played" when it is physically applied to the text.
    # Entering the screen plays it. There are other ways to play it, like pressing the marker.

    Rule: Generating patch from commits
        # A patch is the change to one file between two commits. It holds a list of edits.
        # An empty "remove" is an addition, an empty "add" is a subtraction, and both filled is an edit.
        # "start" and "end" select text in the old file, and both are included. An addition selects nothing, so it has no "end".
        # "line" and "col" start at 1. The line break at the end of a line counts as one more col.
        # Edits are found word by word. Changes with only spaces or line breaks between them join into one edit.

        Scenario: Additons only
            Given I have commit "aaa1" with hello.txt
            """
            foo
            """
            And I have commit "bbb2" with hello.txt
            """
            foo bar
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 1, "col": 4 }, "remove": "", "add": " bar" }
            ] }
            """

        Scenario: Subtraction
            Given I have commit "aaa1" with hello.txt
            """
            foo bar
            """
            And I have commit "bbb2" with hello.txt
            """
            foo
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 1, "col": 4 }, "end": { "line": 1, "col": 7 }, "remove": " bar", "add": "" }
            ] }
            """

        Scenario: Edits
            Given I have commit "aaa1" with hello.txt
            """
            foo bar
            """
            And I have commit "bbb2" with hello.txt
            """
            foo baz
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 1, "col": 5 }, "end": { "line": 1, "col": 7 }, "remove": "bar", "add": "baz" }
            ] }
            """

        Scenario: Addition, edit and subtraction in one patch
            Given I have commit "aaa1" with hello.txt
            """
            foo bar qux old
            """
            And I have commit "bbb2" with hello.txt
            """
            new foo baz qux
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 1, "col": 1 }, "remove": "", "add": "new " },
              { "start": { "line": 1, "col": 5 }, "end": { "line": 1, "col": 7 }, "remove": "bar", "add": "baz" },
              { "start": { "line": 1, "col": 12 }, "end": { "line": 1, "col": 15 }, "remove": " old", "add": "" }
            ] }
            """

        Scenario: Many lines removed are one edit
            Given I have commit "aaa1" with hello.txt
            """
            top
            red one
            red two
            red three
            bottom
            """
            And I have commit "bbb2" with hello.txt
            """
            top
            bottom
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "end": { "line": 4, "col": 10 }, "remove": "red one\nred two\nred three\n", "add": "" }
            ] }
            """

        Scenario: Many lines added are one edit
            Given I have commit "aaa1" with hello.txt
            """
            top
            bottom
            """
            And I have commit "bbb2" with hello.txt
            """
            top
            red one
            red two
            red three
            bottom
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "remove": "", "add": "red one\nred two\nred three\n" }
            ] }
            """

        Scenario: Many lines rewritten are one edit
            Given I have commit "aaa1" with hello.txt
            """
            top
            foo bar
            one two
            bottom
            """
            And I have commit "bbb2" with hello.txt
            """
            top
            bite baz
            four five
            bottom
            """
            Then It generates this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "end": { "line": 3, "col": 7 }, "remove": "foo bar\none two", "add": "bite baz\nfour five" }
            ] }
            """

    @commit:this
    Rule: Additions on this commit

        Background:
            Given I have text "Never to" at line 1 

        Scenario: At The End
            Given I have patch with addition "give you up" at the end of line 1
            When the patch enters the screen and is played
            # Animation here is glide down per word, and the green box expands as it glides down
            Then "give you up" is animated at the end
            And Final text is "Never to give you up"

        Scenario: At any point
            Given I have patch addition at col 7 "gonna "
            When the patch enters the screen and is played
            # Insert in between
            Then "gonna " is animated at col 7
            And the text from col 7 on is pushed to the right, a char at a time
            # Note: my cols may be off so rely on this final text for intent
            And Final text is "Never gonna to"

        Scenario: A new line
            Given I have patch with new line "hello world" at line 2
            When the patch enters the screen and is played
            # The empty line opens first and pushes the lines below it down, then the words glide down like any addition
            Then line 2 opens up
            And "hello world" is animated at line 2 col 1
            And Final text is
            """
            Never to
            hello world
            """

    @commit:this
    Rule: Subtractions

        Background:
            Given I have text "1 2 3" at line 1 

        Scenario: From start
            Given I have a patch with delete from cols "1" to "3"
            When the patch enters the screen and is played
            Then the red box wraps around the string "1 2"
            # Animation here is glide up per word, and the red box shrinks as it glides up
            And I see the <DEL_MARKER> at col 1
            And "1 2" is animated out from col 1
            And Final text is "<DEL_MARKER> 3"

        Scenario: Hovering over <DEL_MARKER>
            Given I have a patch with delete from cols "1" to "3"
            When the patch enters the screen and is played
            And I hover over the <DEL_MARKER>
            And I see the tooltip instant expand and fut the contents of the deleted text
            
        
    @commit:future
    Rule: Additions on next commit
    
        Background:
            Given I have text "1 3 5" at line 1 

        Scenario: No addition this commit
            Given I have future-patch with addition "4 "  at col 5
            When the patch enters the screen and is played
            Then I see the future-patch marker in at col 5
            And Final text is "1 3<FUTURE_MARKER>5"

        Scenario: With addition this commit
            Given I have future-patch with addition " 6"  at the end
            And I have patch with addition "4 "  at col 5
            When the patch enters the screen and is played
            Then I see the future-patch marker in at the end
            And Final text is "1 3 4 5<FUTURE_MARKER>"

        Scenario: A new line in a future commit
            Given I have future-patch with new line "hello world" at line 2
            When the patch enters the screen and is played
            # Markers have a row of their own above their line. The sideways marker goes in that row too, left of the text
            Then I see the sideways future-patch marker in the marker row between line 1 and line 2

        Scenario: Pressing a future marker
            Given I have future-patch with addition " 6"  at the end
            When the patch enters the screen and is played
            # What this is implies is that the future-patch is not always the next
            Then It updates the tracker to the next commit that contains the future-patch

    Rule: A commit shows a diff panel for every file it changed

        Background:
            Given I have a PR with these commits
                | commit | changed files          |
                | aaa1   | hello.txt, goodbye.txt |
                | bbb2   | goodbye.txt            |

        Scenario: All changed files are shown
            When I am on commit "aaa1"
            Then I see a diff panel for "hello.txt"
            And I see a diff panel for "goodbye.txt"

        Scenario: An unpinned diff panel disappears
            Given I am on commit "aaa1"
            And "hello.txt" is unpinned
            When I move to commit "bbb2"
            Then I don't see a diff panel for "hello.txt"
            And I see a diff panel for "goodbye.txt"

        Scenario: A pinned diff panel stays
            Given I am on commit "aaa1"
            And I press the pin toggle on the diff panel for "hello.txt"
            When I move to commit "bbb2"
            # hello.txt did not change in bbb2, it stays because it is pinned
            Then I see a diff panel for "hello.txt"
            And I see a diff panel for "goodbye.txt"

    Rule: A diff panel plays when more than 50% of it is visible on screen

        Background:
            Given I am on a commit that changed many files
            And the diff panel for "last.txt" is off screen to the right

        Scenario: 50% or less is visible
            When I scroll right until 50% of the diff panel for "last.txt" is visible
            Then the patches in "last.txt" are not played

        Scenario: More than 50% is visible
            When I scroll right until more than 50% of the diff panel for "last.txt" is visible
            Then the patches in "last.txt" are played

    Rule: An edit shows its markers once, however many lines it covers

        Scenario: Many lines deleted
            Given I have a patch with one edit that deletes lines 2 to 11
            When the patch enters the screen and is played
            Then I see one <DEL_MARKER>, above line 2

        Scenario: Many lines added in a future commit
            Given I have future-patch with one edit that adds 10 new lines at line 2
            When the patch enters the screen and is played
            Then I see one sideways future-patch marker, above line 2
