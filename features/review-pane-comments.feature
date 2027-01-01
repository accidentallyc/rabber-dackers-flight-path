Feature: Review Pane's Onion Diff Feature
    
    Rule: You can comment on the whole file

        Scenario: Opening the message box
            Given the diff panel for "hello.txt" has loaded
            And I see a message icon at its bottom right
            When I click the message icon
            # The box fits the width of the pane. Its border can be dragged up, to give the box more space
            Then a pop up box appears where I can write my message

        Scenario: The message box before a flight-review is started
            Given I have not started a flight-review
            When I open the message box on "hello.txt"
            Then I see the buttons "Submit", "Cancel" and "Start flight-review"

        Scenario: The message box after a flight-review is started
            Given I have started a flight-review
            When I open the message box on "hello.txt"
            Then I see the buttons "Submit" and "Cancel"
            And I don't see "Start flight-review"
