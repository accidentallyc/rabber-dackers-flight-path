Feature: Onion Diff
    # A patch is "played" when it is physically applied to the text.
    # Entering the screen plays it. There are other ways to play it, like pressing the marker.

    Rule: Generating patch from commits

        Scenario: Additons only
            Given I have commit "aaa1" with hello.txt
            """
            foo
            """
            And I have commit "bbb2" with hello.txt
            """
            foo bar
            """
            Then It generates this patch
            """
            <help me here>
            """

        Scenario: Subtraction
            Given I have commit "aaa1" with hello.txt
            """
            foo bar
            """
            And I have commit "bbb2" with hello.txt
            """
            foo
            """
            Then It generates this patch
            """
            <help me here>
            """

        Scenario: Edits
            Given I have commit "aaa1" with hello.txt
            """
            foo bar
            """
            And I have commit "bbb2" with hello.txt
            """
            foo baz
            """
            Then It generates this patch
            """
            <help me here>
            """

        Scenario: All 3 is this even possible?
            Given I have commit "aaa1" with hello.txt
            """
            foo bar
            """
            And I have commit "bbb2" with hello.txt
            """
            bite baz
            """
            Then It generates this patch
            """
            <help me here>
            """


    @commit:this
    Rule: Additions on this commit

        Background:
            Given I have text "Never to" at line 1 

        Scenario: At The End
            Given I have patch with addition "give you up" at the end of line 1
            When the patch enters the screen and is played
            # Animation here is glide down per word, and the green box expands as it glides down
            Then "give you up" is animated at the end
            And Final text is "Never to give you up"

        Scenario: At any point
            Given I have patch addition at col 6 "gonna "
            When the patch enters the screen and is played
            # Insert in between
            Then "gonna " is animated at col 6
            And the text after col 6 is pushed to the right, a char at a time
            # Note: my cols may be off so rely on this final text for intent
            And Final text is "Never gonna to"
        
    @commit:next
    Rule: Additions on next commit
    
        Background:
            Given I have text "1 3 5" at line 1 

        Scenario: No addition this commit
            Given I have next-patch with addition "4 "  at col 5
            Then I see the next-patch marker in at col 5
            And Final text is "1 3<MARKER>5"

        Scenario: With addition this commit
            Given I have next-patch with addition "6"  at the end
            Given I have patch with addition "4 "  at col 5
            Then I see the next-patch marker in at the end
            And Final text is "1 3 4 5<MARKER>"

    # If a prev comit had a patch
    #