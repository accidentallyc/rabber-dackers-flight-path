Feature: Onion Diff
    # The data structure that the onion diff plays. How it looks on screen is in review-pane.feature.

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

    Rule: An onion diff can span any N commits
        # One commit is the reference. An onion diff has three parts around it, and each part is one patch:
        #   past    from the first commit of the span to the commit before the reference. Already applied, so it does not animate
        #   this    what the reference commit itself changed. Only this part animates
        #   future  from the reference to the last commit of the span. Not applied yet
        # A part can cover many commits, and then many changes in one place become one edit.

        Background:
            Given I have commit "aaa1" with hello.txt
            """
            top
            bottom
            """
            And I have commit "bbb2" with hello.txt
            """
            top
            b1
            b2
            b3
            bottom
            """
            And I have commit "ccc3" with hello.txt
            """
            top
            b1
            b2
            b3
            c1
            c2
            c3
            bottom
            """
            And I have commit "ddd4" with hello.txt
            """
            top
            b1
            b2
            b3
            c1
            c2
            c3
            d1
            d2
            d3
            bottom
            """

        Scenario: The reference is the first commit
            Given the onion diff goes from "aaa1" to "ddd4" with "aaa1" as the reference
            # There can be older commits, but they are outside this onion diff
            Then the past has no patch
            And the future is this patch
            """
            { "from": "aaa1", "to": "ddd4", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "remove": "", "add": "b1\nb2\nb3\nc1\nc2\nc3\nd1\nd2\nd3\n" }
            ] }
            """

        Scenario: The reference is in the middle
            Given the onion diff goes from "aaa1" to "ddd4" with "ccc3" as the reference
            Then the past is this patch
            """
            { "from": "aaa1", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "remove": "", "add": "b1\nb2\nb3\n" }
            ] }
            """
            And this commit is this patch
            """
            { "from": "bbb2", "to": "ccc3", "file": "hello.txt", "edits": [
              { "start": { "line": 5, "col": 1 }, "remove": "", "add": "c1\nc2\nc3\n" }
            ] }
            """
            And the future is this patch
            """
            { "from": "ccc3", "to": "ddd4", "file": "hello.txt", "edits": [
              { "start": { "line": 8, "col": 1 }, "remove": "", "add": "d1\nd2\nd3\n" }
            ] }
            """

        Scenario: The reference is the last commit
            Given the onion diff goes from "aaa1" to "ddd4" with "ddd4" as the reference
            Then the past is this patch
            """
            { "from": "aaa1", "to": "ccc3", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "remove": "", "add": "b1\nb2\nb3\nc1\nc2\nc3\n" }
            ] }
            """
            And this commit is this patch
            """
            { "from": "ccc3", "to": "ddd4", "file": "hello.txt", "edits": [
              { "start": { "line": 8, "col": 1 }, "remove": "", "add": "d1\nd2\nd3\n" }
            ] }
            """
            And It has no future

    Rule: commit-BASE and commit-ALL stand for the two ends of the PR
        # commit-BASE is the commit on the base branch where the PR's branch started. Newer commits on the base branch are not in it. It is a past you cannot navigate to.
        # commit-ALL is every commit in the PR squashed into one. It acts like any other commit, so all the rules still apply.
        # The first commit in the PR is always compared with commit-BASE. So is commit-ALL.

        Background:
            Given commit-BASE has hello.txt
            """
            top
            bottom
            """
            And commit-BASE has goodbye.txt
            """
            bye
            """
            And the first commit "bbb2" changes hello.txt to
            """
            top
            b1
            b2
            bottom
            """
            And "bbb2" changes goodbye.txt to
            """
            see you
            bye
            """
            And the last commit "ccc3" changes only hello.txt to
            """
            top
            b1
            b2
            c1
            c2
            bottom
            """

        Scenario: The first commit is compared with commit-BASE
            Given "bbb2" is the reference
            Then this commit has this patch for hello.txt
            """
            { "from": "commit-BASE", "to": "bbb2", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "remove": "", "add": "b1\nb2\n" }
            ] }
            """
            And the past is commit-BASE, which I cannot navigate to

        Scenario: commit-ALL is compared with commit-BASE
            Given commit-ALL is the reference
            Then this commit has this patch for hello.txt
            """
            { "from": "commit-BASE", "to": "commit-ALL", "file": "hello.txt", "edits": [
              { "start": { "line": 2, "col": 1 }, "remove": "", "add": "b1\nb2\nc1\nc2\n" }
            ] }
            """
            And the past is commit-BASE, which I cannot navigate to
            And It has no future

        Scenario: commit-ALL has every file changed in the PR
            Given commit-ALL is the reference
            # Only "bbb2" changed goodbye.txt
            Then this commit has this patch for goodbye.txt
            """
            { "from": "commit-BASE", "to": "commit-ALL", "file": "goodbye.txt", "edits": [
              { "start": { "line": 1, "col": 1 }, "remove": "", "add": "see you\n" }
            ] }
            """

    Rule: Edge cases to work out later
        # Placeholders. How these should behave is not decided yet.

        Scenario: A huge block that is completely rewritten
            # Words are compared only inside changed lines, so this is slow and heavy when thousands of lines in a row change
            Given I have a commit that rewrites every line of a very long file
            Then TBD
