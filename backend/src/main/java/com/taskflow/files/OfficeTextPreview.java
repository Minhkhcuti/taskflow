package com.taskflow.files;

import org.w3c.dom.*;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.*;
import java.util.zip.*;

/** Read Word text only; never render embedded HTML, fetch relationships or run macros. */
public final class OfficeTextPreview {
    private OfficeTextPreview(){}
    public static String docx(byte[] bytes){
        try(var zip=new ZipInputStream(new ByteArrayInputStream(bytes))){
            ZipEntry entry;int entries=0,total=0;
            while((entry=zip.getNextEntry())!=null){
                if(++entries>300)throw new IOException();
                if(entry.getName().equals("word/document.xml")){
                    byte[] xml=zip.readNBytes(1024*1024+1);
                    if(xml.length>1024*1024)throw new IOException();
                    var factory=DocumentBuilderFactory.newInstance();
                    factory.setNamespaceAware(true);
                    factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING,true);
                    factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
                    factory.setFeature("http://xml.org/sax/features/external-general-entities",false);
                    factory.setFeature("http://xml.org/sax/features/external-parameter-entities",false);
                    factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD,"");
                    factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA,"");
                    factory.setXIncludeAware(false);factory.setExpandEntityReferences(false);
                    var builder=factory.newDocumentBuilder();builder.setErrorHandler(new org.xml.sax.helpers.DefaultHandler());
                    var doc=builder.parse(new ByteArrayInputStream(xml));
                    String ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
                    var paragraphs=doc.getElementsByTagNameNS(ns,"p");
                    StringBuilder out=new StringBuilder();
                    for(int i=0;i<paragraphs.getLength();i++){
                        var text=((Element)paragraphs.item(i)).getElementsByTagNameNS(ns,"t");
                        for(int j=0;j<text.getLength();j++)out.append(text.item(j).getTextContent());
                        out.append('\n');
                        if(out.length()>120000)return out.substring(0,120000)+"\n…";
                    }
                    return out.toString();
                }
                byte[] buf=new byte[8192];int n;
                while((n=zip.read(buf))!=-1){total+=n;if(total>32*1024*1024)throw new IOException();}
            }
        }catch(Exception e){throw new IllegalArgumentException("Document preview unavailable");}
        throw new IllegalArgumentException("Document preview unavailable");
    }
}
