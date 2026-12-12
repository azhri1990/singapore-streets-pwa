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
            "Tap and hold to sprint on foot."
        ];
        function _cycleTip() { var el=document.getElementById('loading-tip'); if(el){ _tipIdx=(_tipIdx+1)%_tips.length; el.textContent=_tips[_tipIdx]; } }
        setInterval(_cycleTip, 4000);
