Feature: Review Pane's Onion Diff Feature
    
    Rule: You can comment on the whole file

        Scenario: Opening the message box
            Given the diff panel for "hello.txt" has loaded
            And I see a message icon at its bottom right
            When I click the message icon
            Then a pop up box appears where I can write my message
