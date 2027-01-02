Feature: Nav Pane
    # The pink panel on the left of the review pane. It is similar to VS Code: large icons on the left, and a panel next to them.

    Rule: The icons change the panel
        # Two icons, each with its own panel: the branch explorer, and below it the staged review pane. See staged-review-pane.feature

        Scenario: Selecting an icon
            When I select the "staged review" icon
            Then the panel shows the "staged review"

        Scenario: Collapsing the panel
            Given the panel is open
            When I collapse the panel
            Then everything to the right of it moves left, even the timeline circles

    Rule: A review is from branch to branch
        # The user pulls all branches first

        Background:
            Given I have pulled the branches "master", "feature/one" and "feature/two"
            And the branch explorer is open

        Scenario: Choosing the branch to review
            When I open the branch section
            Then I can choose from all the branches I pulled

        Scenario Outline: Local and remote branches are split by a divider
            Given "feature/mine" is a local branch
            And "feature/theirs" is a branch on the remote "origin"
            When I open the dropdown in the <section> section
            Then I see "feature/mine" above the divider, with the local branches
            And I see "origin/feature/theirs" below the divider, with the remote branches

            Examples:
                | section       |
                | branch        |
                | target branch |

        Scenario: A branch that is both local and remote
            # The two copies can have different commits
            Given "feature/one" is a local branch
            And "feature/one" is also a branch on the remote "origin"
            When I open the branch section
            Then I see "feature/one" above the divider
            And I see "origin/feature/one" below the divider

        Scenario: The target branch is master by default
            # To discuss later
            When I have not chosen a target branch
            Then the target branch is "master"

        Scenario: Choosing another target branch
            When I choose "feature/two" in the target branch section
            Then the target branch is "feature/two"

        Scenario: Changing branches loads the review pane
            When I change to another branch
            # Kept general on purpose. What loading looks like will change as the app evolves
            Then the UI shows that it is loading
            # A grace period, in case I am just looking through the branches
            And after 2 seconds, the review pane loads the new branch at ALL

        Scenario: Changing branches again during the grace period
            # A debounce. The feedback is instant, but the heavy work waits
            Given I changed to "feature/one" 1 second ago
            When I change to "feature/two"
            Then the 2 seconds start again
            And only "feature/two" is loaded

    Rule: The branch explorer shows every file changed between the two branches

        Background:
            Given I am reviewing "feature/one" against "master"
            And "hello.txt" and "goodbye.txt" are different between the two branches
            And "list.txt" is the same in both

        Scenario: Seeing the changed files
            When I look at the changed files section
            Then I see "hello.txt" and "goodbye.txt"
            And I do not see "list.txt"

        Scenario: The changed files stay the same for every commit
            # There is no file tree for each commit yet
            Given commit "bbb2" only changed "hello.txt"
            When I press the timeline circle for "bbb2"
            Then I still see "hello.txt" and "goodbye.txt" in the changed files section

        Scenario: Switching between tree and flat view
            Given the changed files are "docs/list.txt" and "docs/notes.txt"
            And I see them as a tree, inside the folder "docs"
            When I press the tree/flat view toggle
            Then I see "docs/list.txt" and "docs/notes.txt" as a flat list

        Scenario: Sorting the changed files
            # For later: a regular file sort, by name, by date, by extension etc.
            When I press the sort toggle
            Then TBD

    Rule: I can hide and unhide files from the changed files section
        # So I can hide a file without looking for its diff panel first. The button on the diff panel is in review-pane-onion-diff.feature

        Background:
            Given I am reviewing "feature/one" against "master"
            And "hello.txt" and "goodbye.txt" are different between the two branches
            And ALL is selected
            And I hid "goodbye.txt"

        Scenario: A hidden file is less opaque
            When I look at the changed files section
            Then "goodbye.txt" is less opaque than "hello.txt"

        Scenario: Hovering over a file that is not hidden
            When I hover over "hello.txt" in the changed files section
            Then its file icon is swapped for the hide icon

        Scenario: Hiding a file
            Given I am hovering over "hello.txt" in the changed files section
            When I press the hide icon
            Then I don't see a diff panel for "hello.txt"
            And "hello.txt" is as opaque as "goodbye.txt"

        Scenario: Hovering over a hidden file
            When I hover over "goodbye.txt" in the changed files section
            Then its file icon is swapped for the unhide icon

        Scenario: Unhiding a file
            Given I am hovering over "goodbye.txt" in the changed files section
            When I press the unhide icon
            Then I see a diff panel for "goodbye.txt"
            And "goodbye.txt" is as opaque as "hello.txt"

    Rule: I can hide and unhide a folder from the changed files section
        # A hidden folder also hides the files that are added to it later.
        # Hiding a folder and hiding a file are two separate things. I only see a file when neither the file nor its folder is hidden

        Background:
            Given I am reviewing "feature/one" against "master"
            And "folder/a.txt" and "folder/b.txt" are different between the two branches
            And I see the changed files as a tree
            And ALL is selected

        Scenario: Hovering over a folder that is not hidden
            When I hover over "folder" in the changed files section
            # Next to the arrow that opens and closes the folder, so that one keeps working
            Then a hide icon appears on its row

        Scenario: Hiding a folder
            Given I am hovering over "folder" in the changed files section
            When I press the hide icon
            Then I don't see a diff panel for "folder/a.txt" or "folder/b.txt"
            And "folder" and the files in it are less opaque

        Scenario: A file that is added to a hidden folder later
            Given I hid "folder"
            When a new commit that adds "folder/c.txt" is loaded
            Then I don't see a diff panel for "folder/c.txt"

        Scenario: Hovering over a hidden folder
            Given I hid "folder"
            When I hover over "folder" in the changed files section
            Then an unhide icon appears on its row

        Scenario: Unhiding a folder
            Given I hid "folder"
            When I press the unhide icon of "folder"
            Then I see a diff panel for "folder/a.txt" and "folder/b.txt"

        Scenario: A file that I hid before its folder stays hidden when I unhide the folder
            Given I hid "folder/a.txt"
            And then I hid "folder"
            When I press the unhide icon of "folder"
            Then I see a diff panel for "folder/b.txt"
            But I don't see a diff panel for "folder/a.txt"
            When I press the unhide icon of "folder/a.txt"
            Then I see a diff panel for "folder/a.txt"
