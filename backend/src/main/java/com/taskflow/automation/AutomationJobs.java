package com.taskflow.automation;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class AutomationJobs {
    private static final Logger LOG=LoggerFactory.getLogger(AutomationJobs.class);
    private final AutomationService service;
    public AutomationJobs(AutomationService service){this.service=service;}
    @Scheduled(initialDelayString="${taskflow.automation.delay-ms:10000}",fixedDelayString="${taskflow.automation.delay-ms:10000}")
    public void run(){
        service.scanDue();
        for(long id:service.pending()){
            try{service.process(id);}
            catch(Exception ex){
                // A failed transaction never partially applies an action.
                LOG.warn("Automation run {} failed",id,ex);
                try{service.fail(id);}catch(Exception failure){LOG.warn("Could not record automation failure {}",id,failure);}
            }
        }
    }
}
