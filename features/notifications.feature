Feature: Notifications
    # Only how a notification works. What sends one is in the feature file of whatever sends it

    Scenario: Getting a notification
        When Flight Path notifies me that "Something happened"
        Then a notification appears that says "Something happened"
