Feature: Review Pane's Onion Diff Feature
    # A patch is "played" when it is physically applied to the text.
    # Entering the screen plays it. There are other ways to play it, like pressing the marker.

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

    Rule: A commit shows a diff panel for every file it changed, unless the file is hidden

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

        Scenario: Pinned diff panels stay on the left
            Given I am on commit "aaa1"
            And I press the pin toggle on the diff panel for "hello.txt"
            When I move to commit "bbb2"
            Then the diff panel for "hello.txt" is on the left
            And the diff panel for "goodbye.txt" is to the right of it

    Rule: I can hide files

        Background:
            Given I have a PR with these commits
                | commit | changed files          |
                | aaa1   | hello.txt, goodbye.txt |
                | bbb2   | goodbye.txt            |

        Scenario: The hide button
            When I am on commit "aaa1"
            Then I see a hide button to the right of the pin toggle on the diff panel for "goodbye.txt"

        Scenario: Hiding a file
            Given I am on commit "aaa1"
            When I press the hide button on the diff panel for "goodbye.txt"
            Then I don't see a diff panel for "goodbye.txt"

        Scenario: A hidden file stays hidden on every commit
            Given I am on commit "aaa1"
            And I hid "goodbye.txt"
            When I move to commit "bbb2"
            # goodbye.txt changed in bbb2 too. Hidden files are part of the review session, see review-session.feature
            Then I don't see a diff panel for "goodbye.txt"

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

    @performance
    Rule: The content of a diff panel is only loaded while the panel is on screen
        # Every line in the browser costs time, even in panels I am not looking at. So off screen is not loaded, whether I have been there or not.
        # Other features can have a performance rule too. They all have the tag @performance

        Background:
            Given I am on a commit that changed many files
            And the diff panel for "last.txt" is off screen to the right

        Scenario: A panel I have not scrolled to yet
            When the review pane has loaded
            # The server has read its patches, but the browser does not have the content
            Then the content of "last.txt" is not loaded

        Scenario: A panel that comes on screen
            When I scroll right until the diff panel for "last.txt" is on screen
            Then the content of "last.txt" is loaded

        Scenario: A panel I have scrolled past
            Given I scrolled right until the diff panel for "last.txt" is on screen
            When I scroll left until the diff panel for "last.txt" is off screen
            Then the content of "last.txt" is not loaded anymore

    Rule: Each diff panel has one button to play, pause or replay it

        # The button is on the top right of the panel. It shows what pressing it does to its own panel.
        # Panels still start by themselves, one after another from left to right.
        # The animation of an edit is made of parts: mark the text red, show the marker, delete, open or close lines, add.
        # A pause is not abrupt: the part that is playing finishes first.

        Background:
            Given I am on a commit that changed "first.txt" and "second.txt"
            And both diff panels are on screen

        Scenario: A panel that waits for its turn
            When "first.txt" is playing
            Then the button of "first.txt" is a pause button
            And the button of "second.txt" is a play button

        Scenario: Playing a panel before its turn
            Given "first.txt" is playing
            When I press the play button of "second.txt"
            Then the patches in "second.txt" are played right away
            And "first.txt" pauses

        Scenario: Pausing a panel
            Given "first.txt" is playing
            When I press the pause button of "first.txt"
            Then its button is a play button
            And "first.txt" finishes the part of the animation it is in, such as a line that opens
            And "first.txt" stops before the next part
            And "second.txt" gets its turn

        Scenario: Playing a paused panel
            Given I paused "first.txt" halfway through an edit
            When I press the play button of "first.txt"
            Then "first.txt" goes on from where it stopped

        Scenario: Replaying a panel
            Given every patch in "first.txt" has been played
            Then its button is a replay button
            When I press the replay button of "first.txt"
            Then "first.txt" starts over from the text before the commit

    Rule: An edit shows its markers once, however many lines it covers

        Scenario: Many lines deleted
            Given I have a patch with one edit that deletes lines 2 to 11
            When the patch enters the screen and is played
            Then I see one <DEL_MARKER>, above line 2

        Scenario: Many lines added in a future commit
            Given I have future-patch with one edit that adds 10 new lines at line 2
            When the patch enters the screen and is played
            Then I see one sideways future-patch marker, above line 2

    Rule: The review pane is empty until a branch loads

        Scenario: The app loads
            When I open the app
            Then the review pane is empty
            And the commit timeline is not visible

    Rule: A branch starts on the whole PR

        Background:
            Given I have a PR with commits "aaa1", "bbb2", "ccc3", "ddd4" and "eee5"

        Scenario: A branch loads
            When the review pane loads a branch for the first time
            Then ALL is selected on the timeline
            # commit-ALL and commit-BASE are explained in onion-diff.feature
            And the onion diff goes from commit-BASE to commit-ALL
            And I see a diff panel for every file changed in the PR
            And all the changes in the PR are animated as if they were one commit

        Scenario: Pressing ALL
            Given I am on commit "ccc3"
            When I press ALL, the (A) circle after the last commit
            Then I see the same as when the branch loaded

        Scenario: The extra panels of ALL are temporary
            Given ALL is selected
            And "goodbye.txt" is not pinned
            When I press the timeline circle for a commit that did not change "goodbye.txt"
            Then the diff panel of "goodbye.txt" disappears

        Scenario: Going to one commit
            Given the review pane loaded a branch
            When I press the timeline circle for "ccc3"
            Then only the changes of "ccc3" are animated
            And the text added by "bbb2" is regular text
            # A future marker is not always for the next commit. Changing the size of the onion is a future feature
            And I can see future markers for "ddd4" and for "eee5"

    Rule: The refresh icon gets the latest commits of the branch I am reviewing
        # The icon beside ALL. It gets that one branch, not the whole repo

        Scenario: Refreshing a remote branch
            Given I am reviewing "origin/feature/one"
            And "feature/one" has a new commit "fff6" on the remote "origin"
            When I press the refresh icon
            Then "feature/one" is fetched from "origin"
            And the review pane loads the branch again, with "fff6" on the timeline

        Scenario: Refreshing a local branch
            Given I am reviewing the local branch "feature/one"
            And "feature/one" has a new commit "fff6" on the remote "origin"
            When I press the refresh icon
            Then "feature/one" is pulled from "origin"
            And the review pane loads the branch again, with "fff6" on the timeline

        Scenario: Refreshing keeps me on the commit I was on
            Given I am on commit "ccc3"
            And "feature/one" has a new commit "fff6" on the remote "origin"
            When I press the refresh icon
            # ALL is only where a branch starts when I load it for the first time
            Then I am still on commit "ccc3"
            And "fff6" is on the timeline

        Scenario: Refreshing a local branch that can't be pulled cleanly
            # See notifications.feature
            Given I am reviewing the local branch "feature/one"
            And "feature/one" can't be pulled cleanly from "origin"
            When I press the refresh icon
            Then an error notification surfaces the error of the git pull
