Feature: Notifications
    # Only how a notification works. What sends one is in the feature file of whatever sends it
    # The other features use this, and they say so explicitly: a message is only a notification when its scenario says it is
    # Some messages stay where they are, such as the one in a diff panel when its file can't load because the server is gone
    # TODO: when we implement the actual cucumber, make a shared notification step that every feature can use

    Scenario: Getting a notification
        When Flight Path notifies me that "Something happened"
        Then a notification appears on the top right that says "Something happened"

    Scenario: A notification disappears by itself
        When a notification appears
        # The shade is the timer. It is a shade of the notification's own background
        Then a shade grows across its background, from 0% to 100% of its width, in 5 seconds
        And the notification disappears when the shade reaches 100%

    Scenario: Hovering over a notification pauses its timer
        Given a notification appeared 2 seconds ago
        When I hover over it
        Then its shade stops growing
        And it doesn't disappear
        When I stop hovering over it
        Then its shade grows again from where it stopped

    Scenario: Closing a notification
        Given a notification is visible
        When I press the small (x) button at its end
        Then the notification disappears
