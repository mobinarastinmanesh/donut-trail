const trailRules = Object.freeze({donuts: 12, seconds: 90, lives: 4});
const trailDigits = new Intl.NumberFormat('en-US');

const rescueChallenges = [
    {id:'unhurt', title:'Safe paws', goal:'Bring your cub home without losing a life.'},
    {id:'honey', title:'Wild honey', goal:'Bring your cub home with the wolf’s honey donut.'}
];

function challengeKey(id) { return 'laki.trail.rescue.'+id; }

function showRescueChallenges(list, earned, pendingLabel) {
    list.replaceChildren();
    for(const challenge of rescueChallenges){
        const row=document.createElement('li'), name=document.createElement('strong');
        const status=document.createElement('span'), goal=document.createElement('small');
        name.textContent=challenge.title;
        const complete=earned.has(challenge.id);
        status.textContent=complete?'✓ Earned':pendingLabel;
        if(complete)row.classList.add('earned');
        goal.textContent=challenge.goal;
        row.append(name,status,goal);list.appendChild(row);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const collection=document.getElementById('rescue-collection');
    if(collection){
        function refresh(){
            const earned=new Set();
            try{
                for(const {id} of rescueChallenges){
                    if(localStorage.getItem(challengeKey(id))==='1')earned.add(id);
                }
            }catch(e){}
            showRescueChallenges(collection,earned,'To earn');
            document.getElementById('rescue-count').textContent=earned.size+'/'+rescueChallenges.length;
        }
        refresh();
        window.addEventListener('pageshow',refresh);
        window.addEventListener('storage',refresh);
    }
    for (const element of document.querySelectorAll('[data-rule]')) {
        element.textContent = trailDigits.format(trailRules[element.dataset.rule]);
    }
});
