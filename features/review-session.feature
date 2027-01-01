Feature: Review Session
    # What you are doing on one branch. For the moment it holds the current flight-review and the pinned files.
    # See review-pane-comments.feature for the flight-review, and review-pane-onion-diff.feature for pinning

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

    Rule: A review session holds its own pinned files

        Scenario: Pinned files don't follow me to another branch
            Given I am in the review session for "feature/one"
            And I pinned "hello.txt"
            When I swap to the review session for "feature/two"
            Then "hello.txt" is not pinned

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
