Feature: Notifications
    # Only how a notification works. What sends one is in the feature file of whatever sends it
    # The other features use this, and they say so explicitly: a message is only a notification when its scenario says it is
    # Some messages stay where they are, such as the one in a diff panel when its file can't load because the server is gone
    # TODO: when we implement the actual cucumber, make a shared notification step that every feature can use

    Scenario: Getting a notification
        When Flight Path notifies me that "Something happened"
        Then a notification appears that says "Something happened"
