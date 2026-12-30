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
            Then It has no past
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
