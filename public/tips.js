// Loading-tip rotator (extracted from index.html v4.184 for CSP).
        var _tipIdx = 0;
        var _tips = [
            "Night driving pays more — radar icons mark jobs.",
            "Pay'n Spray clears your wanted heat.",
            "Streetlights glow brighter at night — wet roads reflect neon.",
            "Escape police by breaking line of sight.",
            "MRT stations connect all major districts.",
            "Hawker centres restore health and stamina.",
            "Draw distance slider scales world detail — lower = faster.",
            "Classic lighting = denser fog, warmer dusk, GTA SA mobile look.",
            "Shadow pull-in keeps mobile 30 FPS stable.",
            "Tap and hold to sprint on foot.",
            "Taxi, ambulance, fire truck and scooter side jobs pay per level.",
            "The jetpack waits beside the helipad — hold jump to fly.",
            "Lowriders bounce: press H or the 🔩 pad button.",
            "Turf Club SG takes bets on six runners.",
            "HDB units are best robbed at night — bail before the noise meter maxes.",
            "Dates in the phone app raise affection; every tier pays.",
            "Busted while driving? Your ride waits at the impound lot.",
            "BMX parked near the driving school start.",
            "Triathlons start at Marina Bay and East Coast."
        ];
        function _cycleTip() { var el=document.getElementById('loading-tip'); if(el){ _tipIdx=(_tipIdx+1)%_tips.length; el.textContent=_tips[_tipIdx]; } }
        setInterval(_cycleTip, 4000);
