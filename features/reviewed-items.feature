Feature: Reviewed Items
    # The data structure that says what has been reviewed. A review session maintains it, see review-session.feature.
    # Three things have a reviewed state:
    #   file x commit   one file, in one commit
    #   commit          reviewed when all of its files are reviewed
    #   pr/branch       reviewed when all of its commits are reviewed

    Background:
        Given I am in the review session for "feature/one"
        And "feature/one" has the commit "aaa1" that changes "hello.txt" and "goodbye.txt"
        And "feature/one" has the commit "bbb2" that changes "hello.txt"

    Rule: A file is reviewed for one commit

        Scenario: Reviewing a file in a commit
            When "hello.txt" is reviewed in "aaa1"
            Then "hello.txt" is in reviewed state for "aaa1"
            And "hello.txt" is not in reviewed state for "bbb2"

    Rule: A commit is reviewed when all of its files are reviewed
        # Hidden files count too. In a commit with 3 files, of which 2 are hidden, ticking the visible one doesn't make it reviewed

        Scenario: Some files of a commit are reviewed
            When "hello.txt" is reviewed in "aaa1"
            Then "aaa1" is not in reviewed state

        Scenario: All files of a commit are reviewed
            When "hello.txt" is reviewed in "aaa1"
            And "goodbye.txt" is reviewed in "aaa1"
            Then "aaa1" is in reviewed state

    Rule: A pr/branch is reviewed when all of its commits are reviewed

        Scenario: Some commits of a branch are reviewed
            When all files in "aaa1" are reviewed
            Then "feature/one" is not in reviewed state

        Scenario: All commits of a branch are reviewed
            When all files in "aaa1" are reviewed
            And all files in "bbb2" are reviewed
            Then "feature/one" is in reviewed state

        Scenario: A new commit comes in after the branch was reviewed
            Given "feature/one" is in reviewed state
            When the new commit "ccc3" comes in on "feature/one"
            # Nothing resets it. The files in "ccc3" are not reviewed yet, so not all commits are
            Then "feature/one" is not in reviewed state

    Rule: The checkmark of a diff panel toggles one file as reviewed
        # It is for the commit I am on. On ALL it is for every commit that changed the file

        Scenario: The checkmark
            When I am on commit "aaa1"
            Then I see a checkmark beside the hide button on the diff panel for "hello.txt"

        Scenario: Ticking a file
            Given I am on commit "aaa1"
            When I press the checkmark on the diff panel for "hello.txt"
            Then "hello.txt" is in reviewed state for "aaa1"

        Scenario: Unticking a file
            Given I am on commit "aaa1"
            And I ticked "hello.txt"
            When I press the checkmark on the diff panel for "hello.txt"
            Then "hello.txt" is not in reviewed state for "aaa1"

        Scenario: Unticking a file of a commit that I marked
            Given I am on commit "aaa1"
            And I marked ALL as reviewed
            When I press the checkmark on the diff panel for "hello.txt"
            Then "hello.txt" is not in reviewed state for "aaa1"
            And "aaa1" is not in reviewed state
            And "feature/one" is not in reviewed state

        Scenario: Ticking a file on ALL
            # For when I don't really care about the file
            Given ALL is selected
            When I press the checkmark on the diff panel for "hello.txt"
            Then "hello.txt" is in reviewed state for "aaa1"
            And "hello.txt" is in reviewed state for "bbb2"
            And "goodbye.txt" is not in reviewed state for "aaa1"

    Rule: A pinned file keeps its tick on commits that didn't change it
        # A commit counts its own changes and my pinned files

        Scenario: The tick carries over
            Given I pinned "goodbye.txt"
            And "goodbye.txt" is reviewed in "aaa1"
            When I am on commit "bbb2"
            Then the checkmark on the diff panel for "goodbye.txt" is ticked

        Scenario: A pinned file that is not reviewed
            Given I pinned "goodbye.txt"
            When "hello.txt" is reviewed in "bbb2"
            Then "bbb2" is not in reviewed state

    Rule: The timeline circle of the commit I am on toggles the whole commit as reviewed
        # The circle of another commit still goes to that commit

        Background:
            Given I am on commit "aaa1"

        Scenario: Marking the whole commit
            When I press the timeline circle for "aaa1"
            Then all files in "aaa1" are in reviewed state
            And "aaa1" is in reviewed state

        Scenario: Unmarking the whole commit brings back the files I ticked before
            Given I ticked only "hello.txt"
            And I marked the whole commit "aaa1" as reviewed
            When I press the timeline circle for "aaa1"
            Then "hello.txt" is in reviewed state for "aaa1"
            And "goodbye.txt" is not in reviewed state for "aaa1"
            And "aaa1" is not in reviewed state

        Scenario: Unmarking a commit after I ticked all of its files one by one
            # The exception. Bringing back the ticks would leave the commit reviewed, so it starts from zero instead
            Given I ticked "hello.txt" and "goodbye.txt"
            When I press the timeline circle for "aaa1"
            Then no file in "aaa1" is in reviewed state
            And "aaa1" is not in reviewed state

        Scenario: Unmarking one commit while ALL is marked
            Given I marked ALL as reviewed
            When I press the timeline circle for "aaa1"
            Then "aaa1" is not in reviewed state
            And "bbb2" is in reviewed state
            And "feature/one" is not in reviewed state

    Rule: ALL toggles every commit as reviewed, once I am on ALL
        # The same idea as the circle of a commit, one level up: commits instead of files
        # Pressing ALL while I am on a commit still goes to ALL

        Scenario: Marking all commits
            Given ALL is selected
            When I press ALL
            Then "aaa1" is in reviewed state
            And "bbb2" is in reviewed state
            And "feature/one" is in reviewed state

        Scenario: Unmarking ALL brings back the commits I marked before
            Given I marked only the commit "bbb2" as reviewed
            And I marked ALL as reviewed
            When I press ALL
            Then "bbb2" is in reviewed state
            And "aaa1" is not in reviewed state
            And "feature/one" is not in reviewed state

        Scenario: Unmarking ALL after I marked all of its commits one by one
            # The same exception as for a commit, so it starts from zero
            Given I marked the commits "aaa1" and "bbb2" as reviewed
            And ALL is selected
            When I press ALL
            Then no commit in "feature/one" is in reviewed state
            And "feature/one" is not in reviewed state
