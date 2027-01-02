Feature: Reviewed Items
    # The data structure that says what has been reviewed. A review session maintains it, see review-session.feature.
    # Three things have a reviewed state:
    #   file x commit   one file, in one commit
    #   commit          reviewed when all of its files are reviewed
    #   pr/branch       reviewed when all of its commits are reviewed

    Background:
        Given I am in the review session for "feature/one"
        And "feature/one" has the commit "aaa1" that changes "hello.txt" and "goodbye.txt"
        And "feature/one" has the commit "bbb2" that changes "hello.txt"

    Rule: A file is reviewed for one commit

        Scenario: Reviewing a file in a commit
            When "hello.txt" is reviewed in "aaa1"
            Then "hello.txt" is in reviewed state for "aaa1"
            And "hello.txt" is not in reviewed state for "bbb2"

    Rule: A commit is reviewed when all of its files are reviewed

        Scenario: Some files of a commit are reviewed
            When "hello.txt" is reviewed in "aaa1"
            Then "aaa1" is not in reviewed state

        Scenario: All files of a commit are reviewed
            When "hello.txt" is reviewed in "aaa1"
            And "goodbye.txt" is reviewed in "aaa1"
            Then "aaa1" is in reviewed state

    Rule: A pr/branch is reviewed when all of its commits are reviewed

        Scenario: Some commits of a branch are reviewed
            When all files in "aaa1" are reviewed
            Then "feature/one" is not in reviewed state

        Scenario: All commits of a branch are reviewed
            When all files in "aaa1" are reviewed
            And all files in "bbb2" are reviewed
            Then "feature/one" is in reviewed state
