
import { $, $$, timeFormat, cleanValue } from "./utils";
import { divTimer, timerDigits, timerData , btnRefreshTimer, svgtime, svgalarm } from "./elements";
import { stopAlarm, unlockAudioOnFirstGesture, playAudio } from "./utils/audio";

if (window.__myTimerLoaded) {
  console.log("Timer ya cargado");
  
} else {
  window.__myTimerLoaded = true;

  (async () => {
    let timer = null;
    const currentLimit = 1.5;
    let alarmPlayed = false;
    const prealarm = chrome.runtime.getURL('sounds/pre-alarm.mp3');
    const alarm = chrome.runtime.getURL('sounds/alarm.mp3');

    
    // -------------------------------
    unlockAudioOnFirstGesture();

    function playAlarm1(duration = 15000) {
      playAudio(prealarm, duration);
    }

    function playAlarm2(duration = 3000) {
      playAudio(alarm, duration);
    }    
    // -------------------------------

    
    const divHeader = $("header[role='banner']");
    if (!divHeader) {
      console.warn("No se encontró <header role='banner'> en esta página");
      return; // salir si no existe
    }
    divHeader.append(divTimer);



    const styles = chrome.runtime.getURL('timer-styles.css');
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = styles;
    document.head.append(link);



    async function getAllStates() {
      return new Promise((resolve, reject)=>{
        chrome.runtime.sendMessage({ type: 'GET_TMOS' }, (resp) => {
          if(resp.ok) {
            resolve(resp.data);
          } else {
            console.error("Error cargando la lista de TMOS");
            reject(resp.error)
          }
        });     
      })        
    }

    function getCurrentProcess() {
       try {
        const processValue = $("[id^='radix'] > div > dl > div:nth-child(3) > dd").textContent;

        return !!processValue ? cleanValue(processValue) : null;
      } catch {
        console.error("Error cargando el Proceso");
        return null;
      }
    }

    function getCurrentProduct() {
       try {
        const productValue = $("[data-slot='page-header-subtitle']").textContent;
       
        return !!productValue ? cleanValue(productValue) : null;
      } catch {
        console.error("Error cargando el producto de Shori");
        return null;
      }
    }

    function getCurrentWorking() {
      try {
        const div = $("footer > div > div > div button span[data-slot='select-value']");
       
        return div ? cleanValue(div.innerText) : null;
      } catch {
        console.error("Error cargando el estado de Shori");
        return null;
      }
    }

    function getCurrentCreateDate(){
      try {
        const label = $("[id^='radix'] > div > dl > div:nth-child(4) > dd").textContent;
        const createDateString = label.split(" ")[1];
        
        return !!createDateString ? cleanValue(createDateString) : null;
      } catch {
        console.error("Error cargando la fecha de entrada");
        return null;
      }
    }

    function getCurrentUpdateDate(){
      try {
        const label = $("[id^='radix'] > div > dl > div:nth-child(5) > dd").textContent;
        const updateDateString = label.split(" ")[1];
        
        return !!updateDateString ? cleanValue(updateDateString) : null;
      } catch {
        console.error("Error cargando la ultima actualizacion");
        return null;
      }
    }

    async function getTmoObject() {
      const currentProcess = getCurrentProcess(); 
      const currentProduct = getCurrentProduct();
      const currentWorking = getCurrentWorking();
      const allStates = await getAllStates();

      const stateObj = allStates.find(
        item => cleanValue(item.product) === currentProduct && 
                cleanValue(item.label) === currentWorking
      );

      if(!stateObj) console.error("No coincide el TMO con la lista");        
      return stateObj ? {tmo: stateObj.tmo, currentProcess, currentProduct, currentWorking} : { tmo : 0 };
    }

    async function getTimerData() {
      try { 
        const createTime = getCurrentCreateDate();
        const updateTime = getCurrentUpdateDate();
        const tmoObject = await getTmoObject();
             
        Object.assign(tmoObject, {createTime, updateTime})
        return tmoObject;

      } catch {
        console.error("Error cargando los tiempos de Shori");
        return null;
      }
    }

    function calculateEndTime({ updateTime: time, tmo }) {
      const base = new Date();
      base.setHours(...time.split(":"), 0);
      const endTime = new Date(base.getTime() + tmo * 60 * 1000);
      console.log("Hora final:", endTime.toLocaleTimeString());
      return endTime;
    }

    function isWarningTime(diff) {
      return diff <= currentLimit * 60 * 1000 && diff > 0;
    }

    function getDiff(endTime) {
      return endTime - new Date();
    }

    async function loadTimer() {
      // Detener el temporizador anterior.
      if (timer) {
        clearInterval(timer);
        timer = null;
      }

      // Reiniciar la alarma.
      alarmPlayed = false;
      stopAlarm();
      svgalarm.style.display = "none";
      svgtime.style.display = "block";

      // Comprobar si la página tiene los datos necesarios.
      if (!getCurrentCreateDate() || !getCurrentUpdateDate()) {
        console.warn("No se puede iniciar el timer: faltan las fechas.");
        divTimer.style.display = "none";
        return;
      }

      const timeData = await getTimerData();
      console.log(timeData);

      // La página pudo cambiar mientras se cargaban los datos.
      if (!getCurrentCreateDate() || !getCurrentUpdateDate()) {
        console.warn("El timer se detuvo: ya no se encuentran las fechas.");
        divTimer.style.display = "none";
        return;
      }

      if (!timeData?.tmo) {
        console.warn("No se puede iniciar el timer: no se encontró un TMO.");
        divTimer.style.display = "none";
        return;
      }

      const endTime = calculateEndTime(timeData);

      timerDigits.style.color = "BLUE";
      divTimer.style.display = "flex";
      timerData.innerText = `End: ${endTime.toLocaleTimeString()}`;

      if (getDiff(endTime) <= 0) {
        timerDigits.innerText = "00:00:00";
        divTimer.style.display = "none";
        return;
      }

      timer = setInterval(() => {
        if (!getCurrentCreateDate() || !getCurrentUpdateDate()) {
          clearInterval(timer);
          timer = null;

          alarmPlayed = false;
          stopAlarm();
          divTimer.style.display = "none";

          console.warn("El timer se detuvo: ya no se encuentran las fechas.");
          return;
        }

        const diff = getDiff(endTime);

        if (isWarningTime(diff) && !alarmPlayed) {
          alarmPlayed = true;
          timerDigits.style.color = "RED";
          playAlarm1(30000);
          svgalarm.style.display = "block";
          svgtime.style.display = "none";
        }

        if (diff <= 0) {
          timerDigits.innerText = "00:00:00";
          timerDigits.style.color = "GRAY";

          clearInterval(timer);
          timer = null;

          playAlarm2(30000);
          console.log("timer off");
          return;
        }

        timerDigits.innerText = timeFormat(diff);
      }, 1000);
    }


    //btn refresh
    btnRefreshTimer.addEventListener('click', async () => {

      console.log({timer})
      stopAlarm();
      if (timer) { 
        clearInterval(timer); 
        timer = null; 
      }
      playAlarm1(1000);
     
      await loadTimer();
    })

    divHeader.append(btnRefreshTimer);
  })();
}
