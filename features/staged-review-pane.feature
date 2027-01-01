Feature: Staged Review Pane
    # A panel of the nav pane. Its icon is a basket with a comment message inside, below the branch explorer icon

    Scenario: Opening the staged review pane
        Given I have staged the comment "typo" on "hello.txt"
        When I select the staged review icon
        Then the panel changes to the staged review pane
        And I see "typo" in the list of staged comments
        # The list is wrapped in a white panel
        And I can scroll the list
        And I see a send icon after the list

    Scenario: Seeing the staged comments
        Given I have staged the comment "typo" on "hello.txt"
        And I have staged the comment "Sort these by name" on "docs/list.txt"
        When I open the staged review pane
        # Each item has the file name on top and the comment below it. A thin line separates the items
        Then I see an item with the file name "hello.txt" and the comment "typo"
        And I see an item with the file name "docs/list.txt" and the comment "Sort these by name"

    Scenario: Sending the review
        Given I have staged the comment "typo" on "hello.txt"
        And the staged review pane is open
        When I press the send icon
        Then the review is sent to GitHub
        And a chime plays after it is sent
