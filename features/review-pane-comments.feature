Feature: Review Pane's Onion Diff Feature
    
    Rule: You can comment on the whole file

        Scenario: Opening the message box
            Given the diff panel for "hello.txt" has loaded
            And I see a message icon at its bottom right
            When I click the message icon
            # The box fits the width of the diff panel. Its border can be dragged up, to give the box more space
            Then a pop up box appears where I can write my message

        @flight-review:off
        Scenario: After submitting a comment on the whole file
            Given I wrote "typo" in the message box of "hello.txt"
            When I press "Submit comment"
            Then a ding plays
            And the message box closes

    Rule: You can comment on a line, or a few lines

        Scenario: Commenting on a line
            Given the diff panel for "hello.txt" has loaded
            When my cursor hovers over line 2
            Then a message icon appears beside the line number 2
            When I click the message icon
            Then the message box opens right above line 2
            And line 2 and every line below it are pushed down, so the box covers no text

        @flight-review:off
        Scenario: After submitting a comment on a line
            # So there is no way to delete a comment in this iteration
            Given I wrote "typo" in the message box above line 2
            When I press "Submit comment"
            Then the message box stays above line 2, with "typo" in it
            And its buttons are gone

        @flight-review:on
        Scenario: After adding a comment on a line to the flight-review
            # Like a submitted comment. The badge tells the two apart
            Given I have started a flight-review
            And I wrote "typo" in the message box above line 2
            When I press "Add comment"
            Then the message box stays above line 2, with "typo" in it
            And its buttons are gone
            And it has a gray badge on its bottom right that says "staged in review"

        Scenario: Commenting on a few lines
            Given the diff panel for "hello.txt" has loaded
            When I select a block of text from line 2 to line 4
            Then a message icon appears beside the line number 2, the first line of the selection
            # It shows which lines are included in the comment
            And a line runs from the message icon down to line 4, with a circle at its end

    Rule: You can comment on the whole PR

        Scenario: Opening the message box for a general comment
            Given a branch has loaded
            Then I see a message icon at the bottom right of the review pane, in line with the commit timeline
            When I click the message icon
            # The same message box as for a whole file, but it floats. It is 420px wide, or as wide as fits on a small screen
            Then the message box floats above the message icon

        @flight-review:off
        Scenario: Submitting a general comment
            Given I wrote "Nice work" in the message box above the timeline's message icon
            When I press "Submit comment"
            Then "Nice work" goes to GitHub as a general comment on the PR, not tied to a file

    Rule: The message box is the same for every comment, however I opened it

        @flight-review:off
        Scenario: The message box before a flight-review is started
            Given I have not started a flight-review
            When I open the message box on "hello.txt"
            Then I see the button "Cancel" on the left
            And I see the buttons "Start review" and "Submit comment" on the right

        @flight-review:off
        Scenario: Submitting without a flight-review
            Given I am on commit "aaa1"
            And I have not started a flight-review
            And I wrote "typo" in the message box of "hello.txt"
            When I press "Submit comment"
            Then "typo" goes straight to GitHub, as a single comment on "hello.txt" in commit "aaa1"

        @flight-review:on
        Scenario: The message box after a flight-review is started
            Given I have started a flight-review
            When I open the message box on "hello.txt"
            Then I see the button "Cancel" on the left
            And I see the button "Add comment" on the right
            And I don't see "Start review" or "Submit comment"
