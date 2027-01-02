Feature: Review Session
    # What you are doing on one branch. It holds the current flight-review, the pinned files and other items bespoke to the review session.
    # See review-pane-comments.feature for the flight-review, and review-pane-onion-diff.feature for pinning and hiding

    Background:
        Given I have pulled the branches "feature/one" and "feature/two"
        And both branches changed "hello.txt"

    Rule: A review session starts when a branch is loaded

        Scenario: Loading a branch
            When the review pane loads "feature/one"
            Then a review session for "feature/one" is started

        Scenario: Swapping branches
            Given I am in the review session for "feature/one"
            When the review pane loads "feature/two"
            Then I am in the review session for "feature/two"

        Scenario: Going back to a branch
            Given I pinned "hello.txt" in the review session for "feature/one"
            And I staged the comment "typo" on "hello.txt" there
            And I swapped to the review session for "feature/two"
            When the review pane loads "feature/one" again
            # It reloads the session of that branch, it doesn't start a new one
            Then I am in the review session for "feature/one"
            And "hello.txt" is pinned
            And I see "typo" in the list of staged comments

    Rule: A review session is kept when the server restarts
        # So there is no way to start clean yet

        Scenario: Restarting the server
            Given "feature/one" also changed "goodbye.txt"
            And I pinned "hello.txt" in the review session for "feature/one"
            And I hid "goodbye.txt" there
            And I staged the comment "typo" on "hello.txt" there
            When the server is restarted
            And the review pane loads "feature/one" again
            Then I am in the review session for "feature/one"
            And "hello.txt" is pinned
            And I don't see a diff panel for "goodbye.txt"
            And I see "typo" in the list of staged comments

    Rule: A review session remembers the commit I was on

        Scenario: Going back to a branch puts me on the same commit
            Given I was on commit "ccc3" in the review session for "feature/one"
            And I swapped to the review session for "feature/two"
            When the review pane loads "feature/one" again
            Then I am on commit "ccc3"

    Rule: A review session holds its own pinned files

        Scenario: Pinned files don't follow me to another branch
            Given I am in the review session for "feature/one"
            And I pinned "hello.txt"
            When I swap to the review session for "feature/two"
            Then "hello.txt" is not pinned

    Rule: A review session holds its own hidden files

        Scenario: Hidden files don't follow me to another branch
            Given I am in the review session for "feature/one"
            And I hid "hello.txt"
            When I swap to the review session for "feature/two"
            Then I see a diff panel for "hello.txt"

        Scenario: Hidden files are still hidden when I go back to a branch
            Given I hid "hello.txt" in the review session for "feature/one"
            And I swapped to the review session for "feature/two"
            When the review pane loads "feature/one" again
            Then I don't see a diff panel for "hello.txt"

    Rule: A review session holds its own flight-review

        Scenario: A flight-review doesn't follow me to another branch
            Given I am in the review session for "feature/one"
            And I have started a flight-review
            When I swap to the review session for "feature/two"
            And I open the message box on "hello.txt"
            # The buttons from before a flight-review is started
            Then I see the buttons "Start review" and "Submit comment"

        Scenario: Staged comments don't follow me to another branch
            Given I am in the review session for "feature/one"
            And I have staged the comment "typo" on "hello.txt"
            When I swap to the review session for "feature/two"
            And I open the staged review pane
            Then I don't see "typo" in the list of staged comments
