package com.taskflow.recurring;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class RecurringJobs {
    private static final Logger LOG=LoggerFactory.getLogger(RecurringJobs.class);
    private final RecurringService service;
    public RecurringJobs(RecurringService service){this.service=service;}
    @Scheduled(initialDelayString="${taskflow.recurring.delay-ms:15000}",fixedDelayString="${taskflow.recurring.delay-ms:15000}")
    public void run(){
        for(var candidate:service.pending()){
            try{service.process(candidate);}
            catch(Exception e){
                LOG.warn("Recurring rule {} could not execute",candidate.id(),e);
                try{service.failed(candidate);}catch(Exception failure){LOG.warn("Recurring failure could not be recorded for {}",candidate.id(),failure);}
            }
        }
    }
}
