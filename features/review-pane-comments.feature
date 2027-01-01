Feature: Review Pane's Onion Diff Feature
    
    Rule: You can comment on the whole file

        Scenario: Opening the message box
            Given the diff panel for "hello.txt" has loaded
            And I see a message icon at its bottom right
            When I click the message icon
            # The box fits the width of the diff panel. Its border can be dragged up, to give the box more space
            Then a pop up box appears where I can write my message

        @flight-review:off
        Scenario: The message box before a flight-review is started
            Given I have not started a flight-review
            When I open the message box on "hello.txt"
            Then I see the buttons "Submit", "Cancel" and "Start review"

        @flight-review:off
        Scenario: Submitting without a flight-review
            Given I am on commit "aaa1"
            And I have not started a flight-review
            And I wrote "typo" in the message box of "hello.txt"
            When I press "Submit"
            Then "typo" goes straight to GitHub, as a single comment on "hello.txt" in commit "aaa1"

        @flight-review:on
        Scenario: The message box after a flight-review is started
            Given I have started a flight-review
            When I open the message box on "hello.txt"
            Then I see the buttons "Submit" and "Cancel"
            And I don't see "Start review"

        @flight-review:on
        Scenario: The start button after a flight-review is started
            Given I have started a flight-review
            When I open the message box on "hello.txt"
            Then the "Start review" button has become "Add comment then send review"
