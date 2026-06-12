You asked me to ask rather than guess — these tickets are blocked on things only you can provide:

Ticket 1 (party editor) and 8 (weapon abilities): need controlled save pairs (e.g. toggle party preset 1/2/3 saving after each; before/after mastering one weapon ability). The README's "Suggested chunks" lists the exact captures.
Ticket 3 (boss rebattles): needs phase-by-phase Gilgamesh saves (pre-discovery, pre-fight, defeated, game-resaved).
Ticket 4 (coordinates): needs two same-map saves at slightly different positions + two different-map saves.
Ticket 7 (HP/MP): first question to settle in game — does a current HP edit (without touching max) survive a load? Also a save pair where max HP changes naturally (level up) would let me find the authoritative stat block.
Ticket 10 (chocograss): needs the affected user's broken save, and which reward is actually missing (item, quest flag, dialogue?).
Ticket 6 (cloud sync): is Convex a hard requirement, and do you want me to scaffold the backend (needs a Convex project/credentials)?
Ticket 5 verification: when you can, load a save after applying Queen's Blood: Reset All Opponents on a completed save and check opponents are replayable — that's what gates promoting the resets out of the experimental group.
Ticket 2 (runtime memory editing): doable as Electron-only, but it's a large architectural addition — I'd want your go-ahead on scope before starting.
Nothing is committed — all changes are in the working tree for your review.






New task:
```
New task:

A large majority of my UI (So everything except Materia Loadouts, Enemy Intel and Experimental tab) kinda sucks.



I want to improve my UI and UX across the board, so many features, like the reset all queens blood quests preset for example people keep requesting it, not knowing where it is.



I want the whole app overhauled in a way that makes it really easy to understand all the functionality available to the user and in general is just nice, clean, responsive and fast to use.



I originally wanted the UI to match the UI of FF7 Rebirth but couldnt do a good enough of a job, so maybe you could try that? With like keyboard/controller controls? Idk I'll leave the full creative direction  to you.



My requirements are as fowllows:



All features and functionalities must remain

All promo (paypal, dev shoutout etc must also remain, all be it can be presented in whatever way you see fit)

The sound effects must still be a thing, I really like em. So reagrdless of the UI refactor, I still want the sfx to keep working.

I want a complete overhaul that improves the UI and UX

You can make it look exactly like the in game UI from rebirth if you see fit, or go for something completely different

It must be performant and responsive, the current UI lags alot

It must be intuitive and the user should be able to understand exactly how to use each feature at a glance

The user should also be able to see all available features

Experimental feature like Gilgamesh Rebattle are fully online so feel free to give it a tab of its own

Feel free to use the internet to get your hands on images, videos 3D models sfx music etc for this visual upgrade

The app is primarily web and desktop only so no worries for mobile phones, all be it should be responsive enough to fit in a smaller screen

You are free to allow any other third party libraries like GSAP, MUI, Three JS etc etc

If you need access to any specific design, like screenshots of the in game UI or any other UI that you think would fit, Iam happy to provide them before you get to work.



While you are at it, the original codebase was made by CODEX, while functional I dont like the architecture.

So if you end up doing a deep enough Refactor, here's what I would much prefer as far as architecure goes.

I want proper routing using React Router, deep linking for easier navigation, I want a dedicated Pages folder, I want a dedicated components folder.

App.tsx defines routes, each route leads to a page, each page contains components.

I want proper vercel config, I want proper electron desktop config, I want proper dev config. I have had constant issues with asset resolution, different types of paths used for different build targets resulting in 404s. Better PWA configurations, web version constantly functions very poorly with stale cache, not knowing when there's an update. I also dont like how notifications are handled. I want to use custom style notistack for all notifications like loaded, saved etc etc, all notifications must be notistack. There should be a layout file to keep the layout consistent across the board. In the exact same parent directory there's a project called SheruAppLib that I put together myself in the way I like it, you could maybe use that architecture inspiration.

```


















Ticket 2: Yeah but that is definetely the direction I eventually want to go, where all the changes can be applied on the fly. Essentially cheat engine, and I can provide you with some CheatEngine tables too to maybe mapout the memory addresses better. (But work on this at the end, this is the lowest priority feature for now.)
Ticket 7: Current HP edit does not infact survive. Because the HP is based off of the fowllowing factors: 
- Materia, armor or summon that you have equipped
- Your character's base stats
- Your weapons stats
- Your level

I assume, these are the factors that the game calculates your HP off of, I dont think it has it defined somewhere hard. So the only actual way to get this working I could think of is memory edits again.

Ticket 6: I have installed and logged into CONVEX for you, the rest is all you. I need some basic auth to protect user data. A  very simple account would do, only prompt the user to make an account when they create a new loadout, let them know that its saved locally but they can put it in cloud too to access from other machines.

Ticket 5: Nevermind, the feature is already there and works just fine!








Ticket 1: I have cleaned up the saves folder and added hand made saves for you to hopefully figure the exact data that you are looking for, as well a special save that contains usually impossible characters (Zack and Sephiroth) and I want that feature eventually too where via this save editor you can freely add Zack and Sephiroth the party at any any point in the game. Another thing to account for, the save parsers and what not were all created by a different LLM that has failed to get the party editing and gilgamesh rebattle feature multiple times, so I woudlnt fully trust them. Just a headsup.

Here's a break down of the save files:

- Inside the saves folder, there's a Zack and Sephiroth Saves folder, someone on the internet made those saves. I am not sure how they pulled it off, but they managed to edit the save in a way that makes the game load zack and sephiroth in sections of the game that are simply impossible. ( I would love to have that feature in this app too)
- Then there are named saves for you to use as refrence point to understand what is changing inside the save files exactly, in between each phase.
A small thing to account for before we dig deep is party presets, the game by default has three presets that you can quickly switch between, keep account of that when you are trying to figure out how the saves work and what to patch exactly.
Saves (1 to 4):
- Save 1:
    - The party formation is Cloud Tifa & Yuffie, this is a normal mode save and the current active preset is 1.
    - On preset 2, the formation is Cloud Barret Aerith, exactly in that order where Cloud is the leader again.
    - And on preset 3, its Cloud Barret Tifa
    - Preset one is active on this save
- Save 2:
    - In this save, I have only changed the character in active party slot 3 from Yuffie to Aerith. That's it, nothing else. Everyting else is the exact same as Save 1.
    - The idea is for you to hopefully spot the exact diff between the two saves and see what exactly needs to be modified
- Save 3:
    - In this save, I have now changed both characters in the active party
    - The party formation now is Cloud, Red XIII and Aerith
    - This should give you an idea of two character changes look like
- Save 4:
    - In this save, now we are more towards presets. This save is a continuation from Save 3, and the only difference between Save 3 and this is the active party.
    - I have switched active party from 1 to 2
    - The party formation in preset 2 is: Cloud Barret Aerith.
    - There are no party content changes, just which party preset is active

Saves (5 to 8)
- Save 5:
    - This save is not a continuation from Save 4, but a whole new point of refrence. So dont compare it to the saves before.
    - This is a hard mode save, one that means for this feature, is that unlike normal mode, CLoud can be swapped out. So now all three characters can be changed.
    - In this save, the current active selected party preset is 1
    - And the party formation is: CLoud, Yuffie and Aerith
- Save 6:
    - This one's a very minimal change to help you isolate the exact thing that changes for party
    - Nothing is different from Save 5, except one party member change, I have swapped out Yuffie for Red XIII from the active party
    - Nothing else changed
    - Active party formation is Cloud, Red XIII & Aerith
- Save 7:
    - This is a another minimal change, but a special one. Now I have swapped out the leader, Cloud for Tifa
    - So the active party formation should Tifa, Red XIII and Aerith
- Save 8:
    - This is now a much larger patch, where I have changed the entire party out, could be useful idk
    - The active party formation now is: Barret, Cloud and Yuffie
    - Barret is now party leader
- Save 9:
    - This should be the largest set of changes, because I am making changes across all presets, but still keeping preset 1 active
    - In save 8, the party formation across the three presets was as follows
        1) Barret, Cloud & Yuffie
        2) Cloud, Barret & Red XIII
        3) Tifa, Aerith and Yuffie
    - Now I have changed it to:
        1) Cloud, Red XIII & Yuffie
        2) Tifa, Aerith & Yuffie
        3) Cloud, Red XIII & Barret
    - Active party preset remains 1


Save (10-11)
- Save 10:
    - This save is a nother fresh refrence point and shouldnt be compared to any of the saves before it
    - This save is meant for weapon ability aquisition
    - Its a early game normal mode save, where I have edited in a late game weapon (Umbral Blade) that comes with a learnable ability; Prime Mode
    - In save 10, Cloud hasnt learned it yet, I'll engage into a fighter afterwards that lets me learn it. So in the next save, there might be a little more noise than just the ability being learnt.
- Save 11:
    - All I did, right after save 10, was engage in a fight, learn the ability and then save as fast as I could before more noise made it into the save file
    - So the only key difference should be that Cloud has now learned the Prime Mode ability.






Ticket 3: Inside the saves folder there's another folder now, its called Gilgamesh Saves, where I have phase by saves of each step. Here's a breakdown of all the saves, Ideally I want the user to freely revert to any of these phases.

Here's the breakdown of the save files:

- Save 12:
    - This save file is the absolute start, and also one of the phases the user should be able to revert their save file back to.
    - The current status is:
        - THe party just arrived at Gilgamesh Island
        - But havent stepped inside to actual initiate the questline
- Save 13:
    - I walked further into the Gilgamesh island, ran into Gilgamesh gate, which then made me loose all protorelics as it always does, and unlocked the summon boss gauntlet
    - If we can't recreate save 12, save 13, so this current state is also perfect as one of the states the user should be able to set their game to.
    - Outside of progressing the quest further, a small thing I also doing is to heal Aerith whos in my party and then also swap her out for Barret, that has nothing to do with this feature, but hopefully will let your identify noise that is irrelevant. And from the streamlined progression menu, I also enabled "Always Max Damage" to speed things up.
- Save 14:
    - I walked straight to the nearest gauntlet battle, Phenomenon Intel 2: Shrine of the Hazy Moon, this is a battle against Titan and Bahamut.
    - I defeated them, and saved as fast as I could to reduce any changes outside of clearing the battle. There still would be noise, like the protorelics being added to the inventory, cleared flags for the first battle and minor hp value shifts. But that's about it, I think.
    - This should also be a state the user should be able to revert themselves back to.
- Save 15:
    - Picked up right where I left off and sprinted straight to the next Gauntlet Battle, Phenomenon Intel 4: Isle Outside of Space & Time; battle against Odin and Alexander
    - Defeated them, got rewards, and saved as fast as I could.
    - This should also be a state the user should be able to revert themselves back to.
- Save 16:
    - Picked up right where I left off and sprinted straight to the next Gauntlet Battle, Phenomenon Intel 3: The Genji Armaments; battle against Pheenix and Kujata
    - I defeated them, got my rewards and flags, fast travelled back to the Genji gate, and hit save.
    - This should also be a state the user should be able to revert themselves back to.
- Save 17:
    - This save is rather minimal, all I did was go through the gate and walk up to Gilgamesh, but not close enough to initiate the battle.
    - This is a state that the save editor, currently is already able to set your save to, when I was working on it, I kept running into an issue, where despite correct quest flags, I would always see Chadley there instead of Gilgamesh (Chadley spawns there, once you defeat gilgamesh to give you the final rewards and cutscene).
    - After much research I came to find that somewhere in the save, it also saves which actors are supposed to be present in the scene, once I figured that out I was able to set the save to a point where you can fight gilgamesh again. But yeah obviously the goal now is to be able to do the whole gauntlet.
Save 18:
    - Engaged Gilgamesh
    - DEfeated him
    - Got all the rewards, cutscenes etc etc
    - And saved right after.
    - Dont really have to be a state the user can revert to, but use it more as a refrence point to diff against if need be.







Ticket 4: Inside the saves folder again, there's a new folder now, its called coordinatesSaves, its just two save files, with the characters in save 1 moving from point a to point b in save 2, there's no other changes.

Here's a quick breakdown of those save files:

- Save 1:
    - The party is standing infront of the clothes changing booth inside the chocbo ranch at grasslands
- Save 2:
    - The only change, that should be here is positional coordinate change, because all I did was fast travel a little down south to a chadley tower
    - Litteraly nothing else.
    - So if locational coordinates are saved somewhere inside the save file, they have to be there.













